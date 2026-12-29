import type { DocumentSummary, RemoteMetadata, SyncedData, Timestamp } from '../types';
import { dataOf } from './metadata';

const FIELDS = ['nombre', 'temaId', 'carpeta', 'etiquetas', 'favorito', 'enPapelera'] as const;
type Field = (typeof FIELDS)[number];

const sameField = (a: SyncedData, b: SyncedData, field: Field): boolean =>
  field === 'etiquetas' ? a.etiquetas.join('\n') === b.etiquetas.join('\n') : a[field] === b[field];

export const sameData = (a: SyncedData, b: SyncedData): boolean =>
  FIELDS.every((field) => sameField(a, b, field));

/**
 * Cambios que un borrado hecho en otro dispositivo se llevaría por delante: texto o nombre sin
 * sincronizar, o haberlo restaurado de la papelera.
 */
export const hasPendingWork = (doc: DocumentSummary): boolean =>
  doc.baseRevision === undefined ||
  doc.contentHash !== doc.baseHash ||
  doc.nombre !== doc.baseData?.nombre ||
  (doc.baseData.enPapelera && !doc.enPapelera);

interface Edited {
  local: boolean;
  remote: boolean;
}

/**
 * Une campo a campo lo que ha cambiado en cada lado. Si los dos cambiaron el mismo, manda este
 * dispositivo. Un documento editado en un lado no acaba en la papelera porque el otro lo enviara.
 */
export function mergeData(
  base: SyncedData,
  local: SyncedData,
  remote: SyncedData,
  edited: Edited,
): SyncedData {
  const from = (field: Field) => (sameField(local, base, field) ? remote : local);
  const trashed = from('enPapelera');
  const otherEdited = trashed === local ? edited.remote : edited.local;
  const enPapelera =
    trashed.enPapelera && (local.enPapelera === remote.enPapelera || !otherEdited);
  return dataOf({
    nombre: from('nombre').nombre,
    temaId: from('temaId').temaId,
    carpeta: from('carpeta').carpeta,
    etiquetas: from('etiquetas').etiquetas,
    favorito: from('favorito').favorito,
    enPapelera,
    ...(trashed.deletedAt === undefined ? {} : { deletedAt: trashed.deletedAt }),
  });
}

export type Plan =
  | { kind: 'none' }
  /** El texto cambió en los dos lados. */
  | { kind: 'conflict' }
  /** La versión de Drive pasa a ser la base. `upload`: queda algo de aquí que Drive no tiene. */
  | { kind: 'merge'; takeText: boolean; data: SyncedData; modificado: Timestamp; upload: boolean };

/** Qué hacer con un documento que está aquí y en Drive, sin lápidas. */
export function plan(local: DocumentSummary, remote: RemoteMetadata): Plan {
  const { baseRevision, baseHash } = local;
  const sameText = local.contentHash === remote.contentHash;
  const newest = Math.max(local.modificado, remote.modificado);

  if (baseRevision === undefined) {
    if (!sameText) return { kind: 'conflict' };
    // No se sabe quién cambió qué: valen los datos de la última edición, pero nadie va a la papelera
    // si en el otro lado no lo estaba.
    const latest = local.modificado > remote.modificado ? local : remote;
    const data = dataOf({ ...latest, enPapelera: local.enPapelera && remote.enPapelera });
    return { kind: 'merge', takeText: false, data, modificado: newest, upload: !sameData(data, remote) };
  }

  const base = local.baseData ?? remote;
  const localText = local.contentHash !== baseHash;
  const remoteText = remote.contentHash !== baseHash;
  // Con la misma revisión y otro texto, dos dispositivos subieron a la vez: ninguno parte del otro.
  const forked = remote.revision <= baseRevision;
  if (!sameText && remoteText && (localText || forked)) return { kind: 'conflict' };

  const takeText = !sameText && remoteText;
  const data = mergeData(base, local, remote, {
    local: localText || local.nombre !== base.nombre,
    remote: remoteText || remote.nombre !== base.nombre,
  });
  const upload = (!sameText && !takeText) || !sameData(data, remote);
  if (!upload && !takeText && remote.revision === baseRevision && sameData(data, local)) {
    return { kind: 'none' };
  }
  return { kind: 'merge', takeText, data, modificado: takeText ? remote.modificado : newest, upload };
}
