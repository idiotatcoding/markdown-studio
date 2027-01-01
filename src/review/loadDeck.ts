import { type ExportJob, buildContent } from '../export/blocks';
import { getDocument } from '../documents/repository';
import { flush } from '../documents/session';
import type { DeckProgress, DocumentId } from '../types';
import { cardKeys, loadProgress } from './progress';

export interface Card {
  /** Única entre todos los documentos: dos pueden tener la misma pregunta. */
  id: string;
  key: string;
  docId: DocumentId | undefined;
  /** El documento del que sale. */
  name: string;
  question: readonly Node[];
  answer: readonly Node[];
}

/** Las tarjetas ya dibujadas, con sus fórmulas y sus imágenes, y lo que se sabe de ellas. */
export interface Deck {
  cards: Card[];
  /** Por el `id` de cada tarjeta. */
  progress: DeckProgress;
  /** No se ha podido leer lo que se sabía. */
  unread: boolean;
  /** Los documentos que no se han podido preparar. */
  skipped: string[];
}

export interface Source {
  docId: DocumentId | undefined;
  name: string;
  markdown: string;
}

type Options = Pick<ExportJob, 'locale' | 'theme' | 'signal' | 'screen'>;

/** Cada documento usa su propio worker: con todos a la vez, un móvil se quedaría sin memoria. */
const AT_ONCE = 3;

async function loadOne({ docId, name, markdown }: Source, options: Options): Promise<Deck> {
  const { main, questions } = await buildContent({
    screen: true,
    ...options,
    markdown,
    target: 'print',
    cardsOnly: true,
    onProgress: () => undefined,
  });
  const deck: Deck = { cards: [], progress: {}, unread: false, skipped: [] };
  const keys = await cardKeys(questions);
  const saved = docId
    ? await loadProgress(docId).catch((): DeckProgress => {
        deck.unread = true;
        return {};
      })
    : {};
  [...main.querySelectorAll('.md-cards > .md-card')].forEach((card, index) => {
    const key = keys[index];
    const [question, answer] = card.children;
    if (!key || !question || !answer) return;
    const id = `${docId ?? ''}:${key}`;
    const known = saved[key];
    if (known) deck.progress[id] = known;
    deck.cards.push({
      id,
      key,
      docId,
      name,
      question: [...question.childNodes],
      answer: [...answer.childNodes],
    });
  });
  return deck;
}

/** Las tarjetas de varios documentos, en su orden. Uno que falla no impide repasar los demás. */
export async function loadDeck(sources: readonly Source[], options: Options): Promise<Deck> {
  const decks: Deck[] = [];
  const skipped: string[] = [];
  let failure: unknown;
  for (let start = 0; start < sources.length; start += AT_ONCE) {
    const batch = sources.slice(start, start + AT_ONCE);
    const results = await Promise.allSettled(batch.map((source) => loadOne(source, options)));
    options.signal.throwIfAborted();
    results.forEach((result, index) => {
      if (result.status === 'fulfilled') {
        decks.push(result.value);
        return;
      }
      failure = result.reason;
      skipped.push(batch[index]?.name ?? '');
    });
  }
  if (decks.length === 0 && failure) throw failure as Error;
  return {
    cards: decks.flatMap(({ cards }) => cards),
    progress: Object.assign({}, ...decks.map(({ progress }) => progress)) as DeckProgress,
    unread: decks.some(({ unread }) => unread),
    skipped,
  };
}

/** Los documentos, con lo último que se haya escrito. Los borrados entretanto no cuentan. */
export async function readSources(ids: readonly DocumentId[]): Promise<Source[]> {
  await flush();
  const docs = await Promise.all(ids.map(getDocument));
  return docs.flatMap((doc) =>
    doc && !doc.enPapelera ? [{ docId: doc.id, name: doc.nombre, markdown: doc.contenido }] : [],
  );
}
