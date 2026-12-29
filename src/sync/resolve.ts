import { attempt } from '../documents/actions';
import { announceBackup, announceDocuments } from '../documents/changes';
import { buildDocument, normalizeText } from '../documents/model';
import { flush, followDocument, openLatest, session } from '../documents/session';
import { dictionaries } from '../i18n';
import { syncDictionaries } from '../i18n/sync';
import { notify } from '../state/notice';
import { getPreferences } from '../state/preferences';
import { sha256 } from '../storage/hash';
import type { ConflictResolution, DocumentId, RemoteDocument } from '../types';
import { downloadFromDrive, withoutSyncing } from './controller';
import { dataOf } from './metadata';
import { syncConflicts } from './state';
import { acceptDeletion, keepDeleted, resolveVersions } from './store';

const isOpen = (id: DocumentId) => session.get().doc?.id === id;

/** Versiones de Drive que ninguna lápida cubre. */
function remotesOf(docId: DocumentId): RemoteDocument[] {
  const conflict = syncConflicts.get().find((other) => other.docId === docId);
  return conflict?.kind === 'deletion' ? conflict.remotes : [];
}

/** `Conservar`: el documento sigue, con otro `id`. Lo que tenga Drive se guarda también. */
export async function keepBoth(docId: DocumentId): Promise<void> {
  const open = isOpen(docId);
  if (open && !(await flush())) return;
  const remotes = remotesOf(docId);
  let texts: string[] = [];
  if (remotes.length > 0) {
    try {
      texts = await downloadFromDrive(remotes.map(({ fileId }) => fileId));
    } catch {
      // Sin el texto de Drive no se puede conservar: no se decide nada a medias.
      notify(syncDictionaries[getPreferences().locale].needsDrive);
      return;
    }
  }
  await attempt(async () => {
    const copies = await Promise.all(
      remotes.map(({ meta }, index) =>
        buildDocument({
          ...dataOf({ ...meta, enPapelera: false }),
          contenido: texts[index] ?? '',
          creado: meta.creado,
        }),
      ),
    );
    const { moved, added } = await withoutSyncing(() => keepDeleted(docId, remotes, copies));
    if (open && moved) followDocument(moved);
    await announceDocuments([docId, ...[moved, ...added].flatMap((doc) => (doc ? [doc.id] : []))]);
    announceBackup();
  });
}

/** `Aceptar el borrado`. La confirmación es cosa de la interfaz. */
export async function acceptPurge(docId: DocumentId): Promise<void> {
  await attempt(async () => {
    const open = isOpen(docId);
    if (open) await flush();
    await withoutSyncing(() => acceptDeletion(docId, remotesOf(docId)));
    if (open) await openLatest();
    await announceDocuments([docId]);
  });
}

export async function resolveConflict(
  docId: DocumentId,
  resolution: ConflictResolution,
): Promise<void> {
  if (isOpen(docId) && !(await flush())) return;
  await attempt(async () => {
    const conflict = syncConflicts.get().find((other) => other.docId === docId);
    if (conflict?.kind !== 'version') return;
    const contenido = normalizeText(conflict.contenido);
    const text = { contenido, contentHash: await sha256(contenido) };
    const { conflictCopy } = dictionaries[getPreferences().locale];
    const changed = await withoutSyncing(() =>
      resolveVersions(conflict, resolution, { nombre: conflictCopy, text }),
    );
    await announceDocuments(changed);
    announceBackup();
  });
}
