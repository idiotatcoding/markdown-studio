import { useEffect, useState } from 'react';
import { library } from '../documents/library';
import { flush } from '../documents/session';
import type { Timestamp } from '../types';
import { findDecks, type TodayDeck } from './decks';

export type FoundDecks = { decks: TodayDeck[]; now: Timestamp } | 'failed' | null;

/** Los documentos con tarjetas. null: aún se están buscando. */
export function useDecks(): FoundDecks {
  const { docs } = library.use();
  const [found, setFound] = useState<FoundDecks>(null);

  useEffect(() => {
    let current = true;
    const now = Date.now();
    // Una tarjeta recién escrita también cuenta. Al guardarla, `docs` cambia y se vuelve a leer.
    flush()
      .then(() => findDecks(docs, now))
      .then(
        (decks) => {
          if (current) setFound({ decks, now });
        },
        () => {
          if (current) setFound('failed');
        },
      );
    return () => {
      current = false;
    };
  }, [docs]);

  return found;
}
