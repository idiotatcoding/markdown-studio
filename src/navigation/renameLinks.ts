import { applyContents } from '../documents/actions';
import { getDocument } from '../documents/repository';
import { flush } from '../documents/session';
import { navigationDictionaries } from '../i18n/navigation';
import { logFailure } from '../state/log';
import { notify } from '../state/notice';
import { getPreferences } from '../state/preferences';
import { sha256 } from '../storage/hash';
import type { DocumentId, DocumentSummary, WikiLink } from '../types';
import { readLinks } from './findBacklinks';
import { createResolver, keyOf, linkTo, pathOf, type Resolver } from './links';

type Docs = readonly DocumentSummary[];

/** Si se escribe en un documento mientras tanto, se vuelve a leer. */
const MAX_PASSES = 3;

interface Resolvers {
  before: Resolver<DocumentSummary>;
  after: Resolver<DocumentSummary>;
  /** Los documentos tal como quedan. */
  current: ReadonlyMap<DocumentId, DocumentSummary>;
}

/**
 * Lo que hay que escribir para que el enlace siga llevando al mismo documento: null si no hay que
 * cambiarlo y `false` si no hay forma de escribirlo.
 */
function newTarget(
  target: string,
  source: { before: DocumentSummary; after: DocumentSummary },
  { before, after, current }: Resolvers,
): string | null | false {
  const old = before(target, source.before.carpeta);
  const { carpeta } = source.after;
  if (!old || after(target, carpeta)?.id === old.id) return null;
  const doc = current.get(old.id) ?? old;
  // Quien escribió la carpeta la sigue viendo.
  const withPath = old.carpeta !== '' && keyOf(target) === keyOf(pathOf(old));
  const text = linkTo(doc, withPath ? () => null : after, carpeta);
  return text !== null && after(text, carpeta)?.id === doc.id ? text : false;
}

/** Cambia el destino y deja igual el resto del enlace, también la barra `\|` de las tablas. */
function rewrite(text: string, changes: readonly { link: WikiLink; target: string }[]): string {
  let result = '';
  let copied = 0;
  for (const { link, target } of changes) {
    const rest = /\\?\|.*$|\]\]$/s.exec(text.slice(link.from, link.to))?.[0] ?? ']]';
    result += `${text.slice(copied, link.from)}[[${target}${rest}`;
    copied = link.to;
  }
  return result + text.slice(copied);
}

async function update(before: Docs, after: Docs): Promise<{ changed: number; left: number }> {
  const current = new Map(after.map((doc) => [doc.id, doc]));
  const resolvers = { before: createResolver(before), after: createResolver(after), current };
  let pending = before.filter(({ enPapelera }) => !enPapelera);
  let changed = 0;
  /** Enlaces de cada documento que no se pueden escribir. */
  const left = new Map<DocumentId, number>();
  const result = () => ({ changed, left: [...left.values()].reduce((sum, n) => sum + n, 0) });
  for (let pass = 1; pending.length > 0; pass++) {
    if (pass > MAX_PASSES) throw new Error('Los documentos no dejan de cambiar');
    await flush();
    // La lista puede ser anterior a lo que se acaba de guardar: manda el texto guardado.
    const found = await readLinks(await latest(pending));
    const contents = [];
    const affected: DocumentSummary[] = [];
    for (const doc of pending) {
      const source = { before: doc, after: current.get(doc.id) ?? doc };
      const { hash, links = [] } = found.get(doc.id) ?? {};
      const changes = [];
      left.delete(doc.id);
      for (const link of links) {
        const target = newTarget(link.target, source, resolvers);
        if (target === false) left.set(doc.id, (left.get(doc.id) ?? 0) + 1);
        else if (target !== null) changes.push({ link, target });
      }
      if (changes.length === 0 || !hash) continue;
      affected.push(doc);
      const text = await getDocument(doc.id);
      if (text?.contentHash !== hash) continue;
      const contenido = rewrite(text.contenido, changes);
      contents.push({ id: doc.id, contenido, contentHash: await sha256(contenido), base: hash });
    }
    if (contents.length > 0) await flush();
    const done = contents.length > 0 ? await applyContents(contents, 'before-rename') : [];
    if (!done) return result(); // El motivo ya se ha explicado.
    changed += done.length;
    pending = affected.filter(({ id }) => !done.includes(id));
  }
  return result();
}

/** Los mismos documentos, con el `contentHash` del texto que hay guardado. */
async function latest(docs: Docs): Promise<DocumentSummary[]> {
  const found = await Promise.all(docs.map(({ id }) => getDocument(id)));
  return docs.flatMap((doc, index) => {
    const contentHash = found[index]?.contentHash;
    return contentHash ? [{ ...doc, contentHash }] : [];
  });
}

let queue = Promise.resolve();

/**
 * Tras cambiar el nombre o la carpeta de un documento, los enlaces que llevaban a él, o que ahora
 * llevarían a otro, se escriben de nuevo. Antes se guarda una versión de cada documento.
 */
export function updateLinks(before: Docs, after: Docs, notice: string): Promise<void> {
  // En orden: el siguiente cambio de nombre parte de los enlaces que deja este.
  queue = queue.then(async () => {
    const n = navigationDictionaries[getPreferences().locale];
    const say = (...parts: string[]) => {
      notify([notice, ...parts].filter(Boolean).join(' '));
    };
    try {
      const { changed, left } = await update(before, after);
      if (changed + left === 0) return;
      say(changed > 0 ? n.linksUpdated(changed) : '', left > 0 ? n.linksLeft(left) : '');
    } catch (error) {
      logFailure('unexpected', error);
      say(n.linksFailed);
    }
  });
  return queue;
}
