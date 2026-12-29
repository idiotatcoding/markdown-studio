import { getDocument } from '../documents/repository';
import { wikiLinksOf } from '../renderer/analysis';
import type { DocumentId, DocumentSummary, Sha256, WikiLink } from '../types';
import { createResolver } from './links';

export interface Backlink {
  source: DocumentSummary;
  links: WikiLink[];
}

/** Se analizan por partes: el worker tiene un tiempo máximo para cada una. */
const BATCH = 50;

interface Known {
  /** Versión del texto en la que están estos enlaces. */
  hash: Sha256;
  links: WikiLink[];
}

const known = new Map<DocumentId, Known>();

/** Enlaces de estos documentos. Solo lee los que han cambiado desde la última vez. */
export async function readLinks(
  docs: readonly DocumentSummary[],
): Promise<ReadonlyMap<DocumentId, Known>> {
  const changed = docs.filter(({ id, contentHash }) => known.get(id)?.hash !== contentHash);
  for (let start = 0; start < changed.length; start += BATCH) {
    const batch = changed.slice(start, start + BATCH);
    const found = (await Promise.all(batch.map(({ id }) => getDocument(id)))).filter(
      (doc) => doc !== undefined,
    );
    const links = await wikiLinksOf(found.map(({ contenido }) => contenido));
    found.forEach(({ id, contentHash }, index) => {
      known.set(id, { hash: contentHash, links: links[index] ?? [] });
    });
  }
  return known;
}

/** Documentos que enlazan a este, sin contar la papelera ni los enlaces a sí mismo. */
export async function findBacklinks(
  target: DocumentId,
  docs: readonly DocumentSummary[],
): Promise<Backlink[]> {
  const sources = docs.filter(({ id, enPapelera }) => id !== target && !enPapelera);
  const found = await readLinks(sources);
  const resolve = createResolver(docs);
  return sources.flatMap((source) => {
    const links = (found.get(source.id)?.links ?? []).filter(
      (link) => resolve(link.target, source.carpeta)?.id === target,
    );
    return links.length > 0 ? [{ source, links }] : [];
  });
}
