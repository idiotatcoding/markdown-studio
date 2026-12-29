import { announceBackup, announceDocuments } from '../documents/changes';
import { cleanFolder, cleanName, cleanTags, namesIn, normalizeText, uniqueName } from '../documents/model';
import { flush } from '../documents/session';
import { getPreferences, setPreferences } from '../state/preferences';
import {
  markPending,
  pendingRange,
  read,
  withVaultLock,
  write,
  type WriteTx,
} from '../storage/database';
import { sha256 } from '../storage/hash';
import type { MarkdownDocument, PendingChange, Timestamp } from '../types';
import { downloadBlob } from '../ui/download';
import { type ParsedBackup, serializeBackup } from './format';
import { parseReminder, setReminder } from './reminder';

const LAST_BACKUP = 'last-backup';

/** Todos los documentos, también los de la papelera. Las versiones anteriores no se incluyen. */
export async function createBackup(): Promise<{ text: string; at: Timestamp }> {
  await flush();
  const { at, reminder, ...stored } = await read(async (tx) => {
    const at = Date.now();
    const [documents, tombstones, assets, themes, reminder] = await Promise.all([
      tx.objectStore('docs').getAll(),
      tx.objectStore('tombstones').getAll(),
      tx.objectStore('assets').getAll(),
      tx.objectStore('themes').getAll(),
      tx.objectStore('meta').get('backup-reminder'),
    ]);
    return { at, documents, tombstones, assets, themes, reminder };
  });
  const text = await serializeBackup({
    ...stored,
    settings: { preferences: getPreferences(), reminder: parseReminder(reminder?.value) },
  });
  return { text, at };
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

export async function downloadBackup(): Promise<void> {
  const { text, at } = await createBackup();
  const date = new Date(at).toLocaleString('sv').replace(/[ :]/g, '-');
  downloadBlob(new Blob([text], { type: 'application/json' }), `markdown-studio-${date}.json`);
  await markBackedUp(at);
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
  tombstones: number;
  unreadable: number;
}

const DATA = ['nombre', 'carpeta', 'favorito', 'enPapelera', 'temaId'] as const;

const sameData = (a: MarkdownDocument, b: MarkdownDocument): boolean =>
  DATA.every((key) => a[key] === b[key]) && a.etiquetas.join('\n') === b.etiquetas.join('\n');

async function importAll(
  tx: WriteTx,
  backup: ParsedBackup,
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
    tombstones: 0,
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
  const purged = new Set((await tombstones.getAllKeys()).map(([docId]) => docId));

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
    const target = damaged ? names.damaged(nombre) : nombre;
    if (outcome === 'conflict' || outcome === 'recovered' || outcome === 'damaged') {
      const copy = known.find(
        (other) =>
          other.id !== doc.id &&
          other.contentHash === doc.contentHash &&
          (other.nombre === target || other.nombre.startsWith(`${target} (`)),
      );
      if (copy) outcome = 'same';
    }
    if (outcome === 'same' || outcome === 'kept') {
      report.documents.push({ nombre, outcome });
      continue;
    }
    const next: MarkdownDocument = {
      ...doc,
      id: outcome === 'added' ? doc.id : crypto.randomUUID(),
      nombre: doc.enPapelera ? target : uniqueName(target, namesIn(known, doc.carpeta)),
    };
    await docs.add(next);
    await markPending(tx, `doc:${next.id}`);
    known.push(next);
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
  const { report, changed } = await withVaultLock(() =>
    write((tx) => importAll(tx, { ...backup, documents }, options)),
  );
  await announceDocuments(changed);
  if (options.settings && backup.settings) {
    setPreferences(backup.settings.preferences);
    const { enabled, intervalDays } = backup.settings.reminder;
    await setReminder({ enabled, intervalDays });
  }
  announceBackup();
  return report;
}

