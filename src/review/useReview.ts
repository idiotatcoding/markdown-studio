import { useCallback, useEffect, useState } from 'react';
import { buildContent } from '../export/blocks';
import { getDraftText } from '../state/draft';
import { usePreferences } from '../state/preferences';
import { useDocumentTheme } from '../themes/useDocumentTheme';
import type { DeckProgress, DocumentId } from '../types';
import { cardKeys, loadProgress, saveProgress } from './progress';
import { dueCards, grade } from './schedule';

interface Card {
  key: string;
  question: readonly Node[];
  answer: readonly Node[];
}

/** Las tarjetas ya dibujadas, con sus fórmulas y sus imágenes, y lo que se sabe de ellas. */
interface Deck {
  cards: Card[];
  keys: string[];
}

function cardsIn(main: HTMLElement, keys: readonly string[]): Card[] {
  return [...main.querySelectorAll('.md-cards > .md-card')].flatMap((card, index) => {
    const key = keys[index];
    const [question, answer] = card.children;
    return key && question && answer
      ? [{ key, question: [...question.childNodes], answer: [...answer.childNodes] }]
      : [];
  });
}

/** Un repaso del documento abierto: qué tarjeta toca y qué se sabe de cada una. */
export function useReview(openId: DocumentId | undefined) {
  const { locale } = usePreferences();
  const { theme } = useDocumentTheme();
  // El documento de cuando se abre: mientras tanto no se puede cambiar a otro.
  const [docId] = useState(openId);
  const [deck, setDeck] = useState<Deck | null>(null);
  const [failed, setFailed] = useState(false);
  const [unsaved, setUnsaved] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [progress, setProgress] = useState<DeckProgress>({});
  /** Las que faltan. La primera es la que se ve. */
  const [queue, setQueue] = useState<readonly number[]>([]);
  const [total, setTotal] = useState(0);
  const [shown, setShown] = useState(false);
  /** Las falladas alguna vez en este repaso. */
  const [missed, setMissed] = useState<ReadonlySet<number>>(new Set());

  const start = useCallback((order: readonly number[]) => {
    setQueue(order);
    setTotal(order.length);
    setMissed(new Set());
    setShown(false);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const content = buildContent({
      markdown: getDraftText(),
      locale,
      theme,
      target: 'print',
      screen: true,
      signal,
      onProgress: () => undefined,
    });
    const known = docId
      ? loadProgress(docId).catch(() => {
          if (!signal.aborted) setUnsaved(true);
          return {};
        })
      : Promise.resolve({});
    Promise.all([content, known])
      .then(async ([{ main, questions }, saved]) => {
        const keys = await cardKeys(questions);
        if (signal.aborted) return;
        setProgress(saved);
        setDeck({ cards: cardsIn(main, keys), keys });
        start(dueCards(keys, saved, Date.now()));
      })
      .catch(() => {
        if (!signal.aborted) setFailed(true);
      });
    return () => {
      controller.abort();
    };
    // Con el texto y el tema de cuando se abre: cambiarlos a mitad empezaría de nuevo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [current] = queue;
  const card = current === undefined ? undefined : deck?.cards[current];

  const rate = (known: boolean) => {
    if (!card || current === undefined || !shown) return;
    const at = Date.now();
    const next = grade(progress[card.key], known, at);
    setNow(at);
    setProgress({ ...progress, [card.key]: next });
    if (docId) {
      saveProgress(docId, card.key, next).catch(() => {
        setUnsaved(true);
      });
    }
    const [, ...rest] = queue;
    if (!known) setMissed((previous) => new Set(previous).add(current));
    // Una fallada vuelve al final, hasta que se sepa.
    setQueue(known ? rest : [...rest, current]);
    setShown(false);
  };

  return {
    deck,
    failed,
    unsaved,
    now,
    progress,
    /** La que se ve. */
    card,
    left: queue.length,
    total,
    missed: missed.size,
    shown,
    show: () => {
      setShown(true);
    },
    rate,
    reviewAll: () => {
      start((deck?.cards ?? []).map((_card, index) => index));
    },
  };
}

export type ReviewState = ReturnType<typeof useReview>;
