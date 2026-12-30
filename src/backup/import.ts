import { announceBackup, announceDocuments } from '../documents/changes';
import { cleanFolder, cleanName, cleanTags, namesIn, normalizeText, uniqueName } from '../documents/model';
import { cardsKey } from '../documents/repository';
import { flush } from '../documents/session';
import { setLocale } from '../i18n';
import { setPreferences } from '../state/preferences';
import { announceAssets, toStored } from '../storage/assets';
import { markPending, withVaultLock, write, type WriteTx } from '../storage/database';
import { sha256 } from '../storage/hash';
import { driveSettings } from '../sync/state';
import { COLOR_FIELDS, FONT_FIELDS, SIZE_FIELDS } from '../themes/format';
import { announceThemes, PRESET_NAMES } from '../themes/library';
import type {
  DeckProgress,
  DocumentId,
  DocumentTheme,
  MarkdownDocument,
  Snapshot,
  StoredAsset,
  Tombstone,
} from '../types';
import type { ParsedBackup } from './format';
import { setReminder } from './reminder';

/**
 * `added`: no estaba. `same`: ya estaba igual. `kept`: mismo texto con otros datos; mandan los del
 * dispositivo. `conflict`: texto distinto; se conservan los dos. `recovered`: se había borrado aquí
 * y vuelve con otro `id`. `damaged`: el texto no coincide con su hash y se importa aparte.
 */
export type Outcome = 'added' | 'same' | 'kept' | 'conflict' | 'recovered' | 'damaged';

export interface BackupReport {
  documents: { nombre: string; outcome: Outcome; savedAs?: string }[];
  assets: { added: number; conflicts: number };
  /** `conflicts`: mismo `id` con otros valores; se conservan los dos. */
  themes: { added: number; conflicts: number };
  tombstones: number;
  /** Versiones anteriores añadidas al historial. */
  snapshots: number;
  unreadable: number;
}

const DATA = ['nombre', 'carpeta', 'favorito', 'enPapelera', 'temaId'] as const;

const sameData = (a: MarkdownDocument, b: MarkdownDocument): boolean =>
  DATA.every((key) => a[key] === b[key]) && a.etiquetas.join('\n') === b.etiquetas.join('\n');

const sameLook = (a: DocumentTheme, b: DocumentTheme): boolean =>
  a.design === b.design &&
  a.headingStyle === b.headingStyle &&
  COLOR_FIELDS.every((field) => a.colors[field] === b.colors[field]) &&
  [...FONT_FIELDS, ...SIZE_FIELDS].every((field) => a.typography[field] === b.typography[field]);

/** ¿Es ese nombre, o el que se le pone cuando ya está ocupado? */
const isNameOrCopy = (nombre: string, target: string): boolean =>
  nombre === target || nombre.startsWith(`${target} (`);

/** Devuelve el `id` con el que ha quedado cada tema que ha tenido que cambiarlo. */
async function importThemes(
  tx: WriteTx,
  themes: DocumentTheme[],
  report: BackupReport['themes'],
): Promise<Map<string, string>> {
  const store = tx.objectStore('themes');
  const known = await store.getAll();
  const moved = new Map<string, string>();
  for (const theme of themes) {
    const existing = known.find(({ id }) => id === theme.id);
    if (existing && existing.nombre === theme.nombre && sameLook(existing, theme)) continue;
    if (existing) {
      // Al importar dos veces el mismo archivo, la copia de la primera vez ya está.
      const copy = known.find(
        (other) =>
          sameLook(other, theme) && isNameOrCopy(other.nombre, theme.nombre),
      );
      if (copy) {
        moved.set(theme.id, copy.id);
        continue;
      }
      report.conflicts++;
    } else report.added++;
    const next: DocumentTheme = {
      ...theme,
      id: existing ? crypto.randomUUID() : theme.id,
      nombre: uniqueName(theme.nombre, [
        ...Object.values(PRESET_NAMES),
        ...known.map(({ nombre }) => nombre),
      ]),
    };
    if (existing) moved.set(theme.id, next.id);
    await store.add(next);
    await markPending(tx, `theme:${next.id}`);
    known.push(next);
  }
  return moved;
}

interface Names {
  untitled: string;
  damaged: (name: string) => string;
}

type StoredBackup = Omit<ParsedBackup, 'assets'> & { assets: StoredAsset[] };

/** Antes que los documentos: importar un backup nunca elimina nada del dispositivo. */
async function importTombstones(
  tx: WriteTx,
  tombstones: readonly Tombstone[],
  here: ReadonlySet<DocumentId>,
): Promise<number> {
  const store = tx.objectStore('tombstones');
  let added = 0;
  for (const tombstone of tombstones) {
    const { docId, revision, hash } = tombstone;
    if (here.has(docId) || (await store.getKey([docId, revision, hash]))) continue;
    await store.add(tombstone);
    added++;
  }
  return added;
}

function compare(
  { doc, damaged }: ParsedBackup['documents'][number],
  existing: MarkdownDocument | undefined,
  purged: boolean,
): Outcome {
  if (damaged) return 'damaged';
  if (!existing) return purged ? 'recovered' : 'added';
  if (existing.contentHash !== doc.contentHash) return 'conflict';
  return sameData(existing, doc) ? 'same' : 'kept';
}

interface ImportedDocuments {
  entries: BackupReport['documents'];
  changed: DocumentId[];
  /** Con qué `id` está aquí cada documento del backup. */
  owners: ReadonlyMap<DocumentId, DocumentId>;
}

async function importDocuments(
  tx: WriteTx,
  { documents }: StoredBackup,
  { known, movedThemes, names }: {
    known: MarkdownDocument[];
    movedThemes: ReadonlyMap<string, string>;
    names: Names;
  },
): Promise<ImportedDocuments> {
  const all = [...known];
  const byId = new Map(known.map((doc) => [doc.id, doc]));
  const purged = new Set((await tx.objectStore('tombstones').getAllKeys()).map(([docId]) => docId));
  const entries: BackupReport['documents'] = [];
  const changed: DocumentId[] = [];
  const owners = new Map<DocumentId, DocumentId>();
  for (const { doc: raw, damaged } of documents) {
    const doc = { ...raw, nombre: raw.nombre || names.untitled };
    const { nombre } = doc;
    const outcome = compare({ doc, damaged }, byId.get(doc.id), purged.has(doc.id));
    if (outcome === 'same' || outcome === 'kept') {
      owners.set(doc.id, doc.id);
      entries.push({ nombre, outcome });
      continue;
    }
    const target = damaged ? names.damaged(nombre) : nombre;
    // Al importar dos veces el mismo archivo, las copias de la primera vez ya están.
    const copy =
      outcome === 'added'
        ? undefined
        : all.find(
            (other) =>
              other.id !== doc.id &&
              other.contentHash === doc.contentHash &&
              isNameOrCopy(other.nombre, target),
          );
    if (copy) {
      owners.set(doc.id, copy.id);
      entries.push({ nombre, outcome: 'same' });
      continue;
    }
    const next: MarkdownDocument = {
      ...doc,
      temaId: movedThemes.get(doc.temaId) ?? doc.temaId,
      id: outcome === 'added' ? doc.id : crypto.randomUUID(),
      nombre: doc.enPapelera ? target : uniqueName(target, namesIn(all, doc.carpeta)),
    };
    await tx.objectStore('docs').add(next);
    await markPending(tx, `doc:${next.id}`);
    all.push(next);
    byId.set(next.id, next);
    owners.set(doc.id, next.id);
    changed.push(next.id);
    entries.push({ nombre, outcome, ...(next.nombre === nombre ? {} : { savedAs: next.nombre }) });
  }
  return { entries, changed, owners };
}

async function importAssets(
  tx: WriteTx,
  assets: readonly StoredAsset[],
): Promise<BackupReport['assets']> {
  const store = tx.objectStore('assets');
  const report = { added: 0, conflicts: 0 };
  for (const asset of assets) {
    const existing = await store.get(asset.id);
    if (existing) {
      if (existing.hash !== asset.hash) report.conflicts++;
      continue;
    }
    await store.add(asset);
    await markPending(tx, `asset:${asset.id}`);
    report.added++;
  }
  return report;
}

async function importSnapshots(
  tx: WriteTx,
  snapshots: readonly Snapshot[],
  owners: ImportedDocuments['owners'],
): Promise<number> {
  const store = tx.objectStore('snapshots');
  let added = 0;
  for (const snapshot of snapshots) {
    const docId = owners.get(snapshot.docId);
    if (!docId) continue;
    const { creado, contentHash } = snapshot;
    const existing = await store.index('docId').getAll(docId);
    if (existing.some((other) => other.creado === creado && other.contentHash === contentHash)) continue;
    const free = docId === snapshot.docId && (await store.getKey(snapshot.id)) === undefined;
    await store.add({ ...snapshot, docId, id: free ? snapshot.id : crypto.randomUUID() });
    added++;
  }
  return added;
}

/** De cada tarjeta vale el último repaso, sea el de aquí o el del backup. */
async function importCards(
  tx: WriteTx,
  decks: ParsedBackup['cards'],
  owners: ImportedDocuments['owners'],
): Promise<void> {
  const meta = tx.objectStore('meta');
  for (const { docId, progress } of decks) {
    const owner = owners.get(docId);
    if (!owner) continue;
    const key = cardsKey(owner);
    const merged = { ...((await meta.get(key))?.value as DeckProgress | undefined) };
    for (const [question, card] of Object.entries(progress)) {
      if (card.last > (merged[question]?.last ?? -1)) merged[question] = card;
    }
    await meta.put({ key, value: merged });
  }
}

async function importAll(
  tx: WriteTx,
  backup: StoredBackup,
  names: Names,
): Promise<{ report: BackupReport; changed: DocumentId[] }> {
  const known = await tx.objectStore('docs').getAll();
  const here = new Set(known.map(({ id }) => id));
  const tombstones = await importTombstones(tx, backup.tombstones, here);
  const themes = { added: 0, conflicts: 0 };
  const movedThemes = await importThemes(tx, backup.themes, themes);
  const { entries, changed, owners } = await importDocuments(tx, backup, { known, movedThemes, names });
  const report: BackupReport = {
    documents: entries,
    assets: await importAssets(tx, backup.assets),
    themes,
    tombstones,
    snapshots: await importSnapshots(tx, backup.snapshots, owners),
    unreadable: backup.unreadable,
  };
  await importCards(tx, backup.cards, owners);
  return { report, changed };
}

/** Añade el contenido del backup sin sobrescribir ni eliminar nada. Todo o nada. */
export async function importBackup(
  backup: ParsedBackup,
  options: { settings: boolean; untitled: string; damaged: (name: string) => string },
): Promise<BackupReport> {
  await flush();
  // El hash no se puede calcular dentro de la transacción: los textos se dejan listos antes.
  const documents = await Promise.all(
    backup.documents.map(async ({ doc, damaged }) => {
      const contenido = normalizeText(doc.contenido);
      return {
        damaged,
        doc: {
          ...doc,
          nombre: cleanName(doc.nombre),
          carpeta: cleanFolder(doc.carpeta),
          etiquetas: cleanTags(doc.etiquetas),
          contenido,
          contentHash: contenido === doc.contenido ? doc.contentHash : await sha256(contenido),
        },
      };
    }),
  );
  const assets = await Promise.all(backup.assets.map(toStored));
  const { report, changed } = await withVaultLock(() =>
    write((tx) => importAll(tx, { ...backup, documents, assets }, options)),
  );
  await announceThemes();
  await announceDocuments(changed);
  announceAssets(assets.map(({ id }) => id));
  if (options.settings && backup.settings) {
    const { locale, ...preferences } = backup.settings.preferences;
    setPreferences(preferences);
    await setLocale(locale);
    const { enabled, intervalDays } = backup.settings.reminder;
    await setReminder({ enabled, intervalDays });
    const { drive } = backup.settings;
    // Con la sincronización ya activada aquí, cambiar de cuenta o de carpeta la interrumpiría.
    if (drive && !driveSettings.get()?.enabled) {
      await (await import('../sync/controller')).saveSettings(drive);
    }
  }
  announceBackup();
  return report;
}

