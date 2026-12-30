import { type CSSProperties, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { session } from '../documents/session';
import { buildContent } from '../export/blocks';
import { useI18n } from '../i18n';
import { useReviewI18n } from '../i18n/review';
import { closeDialog } from '../state/dialog';
import { getDraftText } from '../state/draft';
import { usePreferences } from '../state/preferences';
import '../themes/install';
import { useDocumentTheme } from '../themes/useDocumentTheme';
import { themeStyle } from '../themes/variables';
import type { DeckProgress } from '../types';
import { useModal } from '../ui/useModal';
import { cardKeys, loadProgress, saveProgress } from './progress';
import './review.css';
import { daysUntil, dueCards, grade, nextDue } from './schedule';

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

/** Lo que la vista previa ya ha saneado y preparado, sin volver a pasar por HTML. */
function Side({ nodes, className }: { nodes: readonly Node[]; className: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    ref.current?.replaceChildren(...nodes);
  }, [nodes]);
  return <div ref={ref} className={className} />;
}

export default function Review() {
  const t = useI18n();
  const r = useReviewI18n();
  const { locale } = usePreferences();
  const { theme } = useDocumentTheme();
  const { doc } = session.use();
  // El documento de cuando se abre: mientras tanto no se puede cambiar a otro.
  const [docId] = useState(doc?.id);
  const dialog = useRef<HTMLDialogElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const answer = useRef<HTMLDivElement>(null);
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
  useModal(dialog, body);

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

  // El foco va a lo que acaba de aparecer: así un lector de pantalla lo dice.
  useLayoutEffect(() => {
    if (deck) (shown ? answer : body).current?.focus();
  }, [deck, shown, queue]);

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

  const preview = card && grade(progress[card.key], true, now);

  let message = null;
  if (failed) message = <p role="alert">{r.failed}</p>;
  else if (!deck) message = <p role="status">{`${r.preparing}...`}</p>;
  else if (deck.cards.length === 0) {
    message = (
      <>
        <p>{r.none}</p>
        <p>
          <code>{r.example}</code>
        </p>
      </>
    );
  } else if (!card) {
    const wait = daysUntil(nextDue(deck.keys, progress), now);
    message = (
      <>
        <h2>{total > 0 ? r.done : r.nothingToday}</h2>
        {total > 0 && <p>{r.result(total - missed.size, total)}</p>}
        {wait > 0 && <p>{r.next(wait)}</p>}
      </>
    );
  }
  const finished = deck !== null && !card;

  return (
    <dialog
      ref={dialog}
      className="review"
      aria-label={r.reviewCards}
      style={themeStyle(theme)}
      onCancel={(event) => {
        event.preventDefault();
        closeDialog();
      }}
      onKeyDown={(event) => {
        if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || !card) return;
        if (event.key === '1') rate(false);
        else if (event.key === '2') rate(true);
        else if (/^( |Enter)$/.test(event.key) && !shown) {
          // En un botón, Intro y espacio lo pulsan.
          if ((event.target as Element).closest('a, button, summary')) return;
          event.preventDefault();
          setShown(true);
        }
      }}
      onClick={(event) => {
        // Los enlaces a otra parte del documento no tienen aquí a dónde ir.
        if ((event.target as Element).closest('a[href^="#"]')) event.preventDefault();
      }}
    >
      <div className="review-top">
        <strong>{doc?.nombre ?? t.appName}</strong>
        {card && <span>{r.left(queue.length)}</span>}
        <button type="button" className="button" onClick={closeDialog}>
          {finished || failed ? r.close : r.finish}
        </button>
      </div>
      <div
        className="review-progress"
        style={{ '--done': total > 0 ? (total - queue.length) / total : 0 } as CSSProperties}
      />
      {unsaved && (
        <p className="review-warning" role="alert">
          {r.notSaved}
        </p>
      )}
      <div ref={body} className="review-body" tabIndex={-1}>
        {card ? (
          <div className="review-card md-content">
            <p className="review-label">{r.question}</p>
            <Side nodes={card.question} className="review-question" />
            {shown && (
              <div ref={answer} className="review-answer" tabIndex={-1}>
                <p className="review-label">{r.answer}</p>
                <Side nodes={card.answer} className="review-text" />
              </div>
            )}
          </div>
        ) : (
          <div className="review-message">{message}</div>
        )}
      </div>
      <div className="review-actions">
        {card && !shown && (
          <button
            type="button"
            className="button button-primary"
            onClick={() => {
              setShown(true);
            }}
          >
            {r.show}
          </button>
        )}
        {card && shown && preview && (
          <>
            <button
              type="button"
              className="button"
              aria-keyshortcuts="1"
              onClick={() => {
                rate(false);
              }}
            >
              {r.unknown} <small>{r.again}</small>
            </button>
            <button
              type="button"
              className="button button-primary"
              aria-keyshortcuts="2"
              onClick={() => {
                rate(true);
              }}
            >
              {r.known} <small>{r.returns(daysUntil(preview.due, now))}</small>
            </button>
          </>
        )}
        {finished && total === 0 && deck.cards.length > 0 && (
          <button
            type="button"
            className="button"
            onClick={() => {
              start(deck.cards.map((_card, index) => index));
            }}
          >
            {r.reviewAll}
          </button>
        )}
      </div>
    </dialog>
  );
}
