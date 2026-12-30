import { useCallback, useEffect, useState } from 'react';
import { getDraftText } from '../state/draft';
import { usePreferences } from '../state/preferences';
import { useDocumentTheme } from '../themes/useDocumentTheme';
import type { DeckProgress, DocumentSummary, ReviewTarget } from '../types';
import { type Deck, loadDeck, readSources } from './loadDeck';
import { saveProgress } from './progress';
import { dueCards, grade, pickCards } from './schedule';

const idsOf = ({ cards }: Deck): string[] => cards.map(({ id }) => id);

/** Un repaso: qué tarjeta toca y qué se sabe de cada una. Sin `target`, el del documento abierto. */
export function useReview(openDoc: DocumentSummary | null, target?: ReviewTarget) {
  const { locale } = usePreferences();
  const { theme } = useDocumentTheme();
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
    const sources = target
      ? readSources(target.docIds)
      : Promise.resolve([
          { docId: openDoc?.id, name: openDoc?.nombre ?? '', markdown: getDraftText() },
        ]);
    sources
      .then((found) => loadDeck(found, { locale, theme, signal }))
      .then((loaded) => {
        if (signal.aborted) return;
        const at = Date.now();
        setNow(at);
        setUnsaved(loaded.unread);
        setProgress(loaded.progress);
        setDeck(loaded);
        const ids = idsOf(loaded);
        start(
          target
            ? pickCards(ids, loaded.progress, at, target.only)
            : dueCards(ids, loaded.progress, at),
        );
      })
      .catch(() => {
        if (!signal.aborted) setFailed(true);
      });
    return () => {
      controller.abort();
    };
    // Con el documento, el texto y el tema de cuando se abre: cambiarlos a mitad empezaría de nuevo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [current] = queue;
  const card = current === undefined ? undefined : deck?.cards[current];

  const rate = (known: boolean) => {
    if (!card || current === undefined || !shown) return;
    const at = Date.now();
    const next = grade(progress[card.id], known, at);
    setNow(at);
    setProgress({ ...progress, [card.id]: next });
    if (card.docId) {
      saveProgress(card.docId, card.key, next).catch(() => {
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
