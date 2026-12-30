import { useEffect, useState } from 'react';
import { library } from '../documents/library';
import { flush } from '../documents/session';
import { useReviewI18n } from '../i18n/review';
import { openDialog } from '../state/dialog';
import type { ReviewTarget, Timestamp } from '../types';
import { daysUntil } from './schedule';
import { findDecks, type TodayDeck } from './today';
import './today.css';

const review = (decks: readonly TodayDeck[], only: ReviewTarget['only']) => {
  openDialog({ name: 'reviewCards', target: { docIds: decks.map(({ doc }) => doc.id), only } });
};

function Decks({ decks, only }: { decks: readonly TodayDeck[]; only: ReviewTarget['only'] }) {
  const r = useReviewI18n();
  return (
    <ul className="today-decks">
      {decks.map((deck) => (
        <li key={deck.doc.id}>
          <button
            type="button"
            className="fragment"
            aria-haspopup="dialog"
            onClick={() => {
              review([deck], only);
            }}
          >
            <span>
              <strong>{deck.doc.nombre}</strong>{' '}
              {deck.doc.carpeta && <small>{deck.doc.carpeta}</small>}
            </span>{' '}
            <span className="today-count">
              {only === 'due' ? r.due(deck.due) : r.fresh(deck.fresh)}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Lo que toca repasar hoy, de todos los documentos. */
export default function Today() {
  const r = useReviewI18n();
  const { docs } = library.use();
  const [found, setFound] = useState<{ decks: TodayDeck[]; now: Timestamp } | 'failed' | null>(null);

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

  if (found === null) return <p role="status">{`${r.searching}...`}</p>;
  if (found === 'failed') return <p role="alert">{r.todayFailed}</p>;
  const { decks, now } = found;
  if (decks.length === 0) {
    return (
      <>
        <p>{r.noCards}</p>
        <p>
          <code>{r.example}</code>
        </p>
      </>
    );
  }
  const due = decks.filter((deck) => deck.due > 0);
  const fresh = decks.filter((deck) => deck.fresh > 0);
  const total = due.reduce((sum, deck) => sum + deck.due, 0);
  const wait = daysUntil(Math.min(...decks.map(({ next }) => next)), now);
  return (
    <>
      {total > 0 ? (
        <>
          <p>{r.dueToday(total, due.length)}</p>
          <button
            type="button"
            className="button button-primary"
            aria-haspopup="dialog"
            onClick={() => {
              review(due, 'due');
            }}
          >
            {r.reviewDue(total)}
          </button>
          {due.length > 1 && <Decks decks={due} only="due" />}
        </>
      ) : (
        <p>
          {`${r.nothingToday}.`} {Number.isFinite(wait) && r.next(wait)}
        </p>
      )}
      {fresh.length > 0 && (
        <section aria-labelledby="today-fresh">
          <h3 id="today-fresh">{r.notStarted}</h3>
          <Decks decks={fresh} only="new" />
          <p className="hint">{r.notStartedHint}</p>
        </section>
      )}
    </>
  );
}
