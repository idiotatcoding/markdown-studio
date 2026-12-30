import { announceBackup, announceDocuments } from '../documents/changes';
import { cleanFolder, cleanName, cleanTags, namesIn, normalizeText, uniqueName } from '../documents/model';
import { cardsKey, getAllDocuments } from '../documents/repository';
import { flush } from '../documents/session';
import { setLocale } from '../i18n';
import { getPreferences, setPreferences } from '../state/preferences';
import {
  markPending,
  pendingRange,
  read,
  withVaultLock,
  write,
  type WriteTx,
} from '../storage/database';
import { announceAssets, fromStored, toStored } from '../storage/assets';
import { sha256 } from '../storage/hash';
import { driveSettings, SETTINGS_KEY } from '../sync/state';
import { COLOR_FIELDS, FONT_FIELDS, SIZE_FIELDS } from '../themes/format';
import { announceThemes, PRESET_NAMES } from '../themes/library';
import type { DeckProgress, DocumentTheme, MarkdownDocument, PendingChange, StoredAsset, Timestamp } from '../types';
import { downloadBlob } from '../ui/download';
import { driveBackup, type ParsedBackup, serializeBackup } from './format';
import { parseReminder, setReminder } from './reminder';

const LAST_BACKUP = 'last-backup';
const OPTIONS = 'backup-options';

/** Todos los documentos, también los de la papelera. */
export async function createBackup({ history = false } = {}): Promise<{ file: Blob; at: Timestamp }> {
  await flush();
  const { at, reminder, drive, decks, ...stored } = await read(async (tx) => {
    const at = Date.now();
    const [documents, tombstones, assets, themes, reminder, drive, decks, snapshots] = await Promise.all([
      tx.objectStore('docs').getAll(),
      tx.objectStore('tombstones').getAll(),
      tx.objectStore('assets').getAll(),
      tx.objectStore('themes').getAll(),
      tx.objectStore('meta').get('backup-reminder'),
      tx.objectStore('meta').get(SETTINGS_KEY),
      tx.objectStore('meta').getAll(IDBKeyRange.bound(cardsKey(''), cardsKey('\uffff'))),
      history ? tx.objectStore('snapshots').getAll() : undefined,
    ]);
    const stored = { documents, tombstones, assets, themes, ...(snapshots && { snapshots }) };
    return { at, reminder, drive, decks, ...stored };
  });
  const file = await serializeBackup({
    ...stored,
    assets: stored.assets.map(fromStored),
    cards: decks.map(({ key, value }) => ({
      docId: key.slice(cardsKey('').length),
      progress: value as DeckProgress,
    })),
    settings: {
      preferences: getPreferences(),
      reminder: parseReminder(reminder?.value),
      drive: driveBackup(drive?.value),
    },
  });
  return { file, at };
}

/** Lo cambiado después de leer los datos sigue pendiente. */
export async function markBackedUp(at: Timestamp): Promise<void> {
  await write(async (tx) => {
    const meta = tx.objectStore('meta');
    for (const { key, value } of await meta.getAll(pendingRange())) {
      const { last } = value as PendingChange;
      if (last <= at) await meta.delete(key);
      else await meta.put({ key, value: { since: at, last } satisfies PendingChange });
    }
    await meta.put({ key: LAST_BACKUP, value: at });
  });
  announceBackup();
}

export const getLastBackup = (): Promise<Timestamp | null> =>
  read(async (tx) => {
    const value = (await tx.objectStore('meta').get(LAST_BACKUP))?.value;
    return typeof value === 'number' ? value : null;
  });

const fileName = (at: Timestamp) =>
  `markdown-studio-${new Date(at).toLocaleString('sv').replace(/[ :]/g, '-')}`;

/** Lo elegido la última vez. La contraseña no se guarda. */
export interface BackupOptions {
  history: boolean;
  encrypted: boolean;
}

export const getBackupOptions = (): Promise<BackupOptions> =>
  read(async (tx) => {
    const value = (await tx.objectStore('meta').get(OPTIONS))?.value as
      Partial<BackupOptions> | undefined;
    return { history: value?.history === true, encrypted: value?.encrypted === true };
  });

export async function downloadBackup(history = false, password = ''): Promise<void> {
  const { file, at } = await createBackup({ history });
  if (password) {
    const { encryptBackup } = await import('./encryption');
    downloadBlob(await encryptBackup(file, password), `${fileName(at)}.backup`);
  } else downloadBlob(file, `${fileName(at)}.json`);
  const value: BackupOptions = { history, encrypted: password !== '' };
  await write((tx) => tx.objectStore('meta').put({ key: OPTIONS, value }));
  await markBackedUp(at);
}

/** Todos los documentos fuera de la papelera, para otro programa. No cuenta como backup. */
export async function downloadMarkdownZip(): Promise<void> {
  await flush();
  const { markdownZip } = await import('../export/markdownZip');
  const docs = (await getAllDocuments()).filter(({ enPapelera }) => !enPapelera);
  downloadBlob((await markdownZip(docs)).file, `${fileName(Date.now())}.zip`);
}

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
          sameLook(other, theme) &&
          (other.nombre === theme.nombre || other.nombre.startsWith(`${theme.nombre} (`)),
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

async function importAll(
  tx: WriteTx,
  backup: Omit<ParsedBackup, 'assets'> & { assets: StoredAsset[] },
  names: { untitled: string; damaged: (name: string) => string },
): Promise<{ report: BackupReport; changed: string[] }> {
  const docs = tx.objectStore('docs');
  const tombstones = tx.objectStore('tombstones');
  const known = await docs.getAll();
  const byId = new Map(known.map((doc) => [doc.id, doc]));
  const changed: string[] = [];
  const report: BackupReport = {
    documents: [],
    assets: { added: 0, conflicts: 0 },
    themes: { added: 0, conflicts: 0 },
    tombstones: 0,
    snapshots: 0,
    unreadable: backup.unreadable,
  };

  // Antes que los documentos: importar un backup nunca elimina nada del dispositivo.
  for (const tombstone of backup.tombstones) {
    if (byId.has(tombstone.docId)) continue;
    const { docId, revision, hash } = tombstone;
    if (await tombstones.getKey([docId, revision, hash])) continue;
    await tombstones.add(tombstone);
    report.tombstones++;
  }
  const movedThemes = await importThemes(tx, backup.themes, report.themes);
  const purged = new Set((await tombstones.getAllKeys()).map(([docId]) => docId));

  /** Con qué `id` está aquí cada documento del backup. */
  const owners = new Map<string, string>();
  for (const { doc, damaged } of backup.documents) {
    const nombre = doc.nombre || names.untitled;
    const existing = byId.get(doc.id);
    let outcome: Outcome = 'added';
    if (damaged) outcome = 'damaged';
    else if (existing) {
      if (existing.contentHash !== doc.contentHash) outcome = 'conflict';
      else outcome = sameData(existing, { ...doc, nombre }) ? 'same' : 'kept';
    } else if (purged.has(doc.id)) outcome = 'recovered';

    // Al importar dos veces el mismo archivo, las copias de la primera vez ya están.
    owners.set(doc.id, doc.id);
    const target = damaged ? names.damaged(nombre) : nombre;
    if (outcome === 'conflict' || outcome === 'recovered' || outcome === 'damaged') {
      const copy = known.find(
        (other) =>
          other.id !== doc.id &&
          other.contentHash === doc.contentHash &&
          (other.nombre === target || other.nombre.startsWith(`${target} (`)),
      );
      if (copy) {
        outcome = 'same';
        owners.set(doc.id, copy.id);
      }
    }
    if (outcome === 'same' || outcome === 'kept') {
      report.documents.push({ nombre, outcome });
      continue;
    }
    const next: MarkdownDocument = {
      ...doc,
      temaId: movedThemes.get(doc.temaId) ?? doc.temaId,
      id: outcome === 'added' ? doc.id : crypto.randomUUID(),
      nombre: doc.enPapelera ? target : uniqueName(target, namesIn(known, doc.carpeta)),
    };
    await docs.add(next);
    await markPending(tx, `doc:${next.id}`);
    known.push(next);
    owners.set(doc.id, next.id);
    byId.set(next.id, next);
    changed.push(next.id);
    report.documents.push({
      nombre,
      outcome,
      ...(next.nombre === nombre ? {} : { savedAs: next.nombre }),
    });
  }

  for (const asset of backup.assets) {
    const existing = await tx.objectStore('assets').get(asset.id);
    if (existing) {
      if (existing.hash !== asset.hash) report.assets.conflicts++;
      continue;
    }
    await tx.objectStore('assets').add(asset);
    await markPending(tx, `asset:${asset.id}`);
    report.assets.added++;
  }

  const snapshots = tx.objectStore('snapshots');
  for (const snapshot of backup.snapshots) {
    const docId = owners.get(snapshot.docId);
    if (!docId) continue;
    const { creado, contentHash } = snapshot;
    const existing = await snapshots.index('docId').getAll(docId);
    if (existing.some((other) => other.creado === creado && other.contentHash === contentHash)) continue;
    const free = docId === snapshot.docId && (await snapshots.getKey(snapshot.id)) === undefined;
    await snapshots.add({ ...snapshot, docId, id: free ? snapshot.id : crypto.randomUUID() });
    report.snapshots++;
  }

  const meta = tx.objectStore('meta');
  for (const { docId, progress } of backup.cards) {
    const owner = owners.get(docId);
    if (!owner) continue;
    const merged = { ...((await meta.get(cardsKey(owner)))?.value as DeckProgress | undefined) };
    // De cada tarjeta vale el último repaso, sea el de aquí o el del backup.
    for (const [key, card] of Object.entries(progress)) {
      if (card.last > (merged[key]?.last ?? -1)) merged[key] = card;
    }
    await meta.put({ key: cardsKey(owner), value: merged });
  }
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

