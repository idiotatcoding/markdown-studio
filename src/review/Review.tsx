import { type CSSProperties, useLayoutEffect, useRef } from 'react';
import { session } from '../documents/session';
import { useI18n } from '../i18n';
import { useReviewI18n } from '../i18n/review';
import { closeDialog } from '../state/dialog';
import '../themes/install';
import { useDocumentTheme } from '../themes/useDocumentTheme';
import { themeStyle } from '../themes/variables';
import type { ReviewTarget } from '../types';
import { useModal } from '../ui/useModal';
import './review.css';
import { daysUntil, grade, nextDue } from './schedule';
import { type ReviewState, useReview } from './useReview';

/** Lo que la vista previa ya ha saneado y preparado, sin volver a pasar por HTML. */
function Side({ nodes, className }: { nodes: readonly Node[]; className: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    ref.current?.replaceChildren(...nodes);
  }, [nodes]);
  return <div ref={ref} className={className} />;
}

/** Lo que se dice cuando no hay ninguna tarjeta que enseñar. */
function Message({ review: { deck, failed, progress, now, total, missed } }: { review: ReviewState }) {
  const r = useReviewI18n();
  if (failed) return <p role="alert">{r.failed}</p>;
  if (!deck) return <p role="status">{`${r.preparing}...`}</p>;
  if (deck.cards.length === 0) {
    return (
      <>
        <p>{r.none}</p>
        <p>
          <code>{r.example}</code>
        </p>
      </>
    );
  }
  const wait = daysUntil(nextDue(
    deck.cards.map(({ id }) => id),
    progress,
  ), now);
  return (
    <>
      <h2>{total > 0 ? r.done : r.nothingToday}</h2>
      {total > 0 && <p>{r.result(total - missed, total)}</p>}
      {wait > 0 && <p>{r.next(wait)}</p>}
    </>
  );
}

function Actions({ review }: { review: ReviewState }) {
  const r = useReviewI18n();
  const { deck, card, shown, total, progress, now, show, rate, reviewAll } = review;
  let buttons = null;
  if (card && !shown) {
    buttons = (
      <button type="button" className="button button-primary" onClick={show}>
        {r.show}
      </button>
    );
  } else if (card) {
    const { due } = grade(progress[card.id], true, now);
    buttons = (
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
          {r.known} <small>{r.returns(daysUntil(due, now))}</small>
        </button>
      </>
    );
  } else if (deck && deck.cards.length > 0 && total === 0) {
    buttons = (
      <button type="button" className="button" onClick={reviewAll}>
        {r.reviewAll}
      </button>
    );
  }
  return <div className="review-actions">{buttons}</div>;
}

interface Props {
  /** Sin él, el documento abierto. */
  target?: ReviewTarget;
  onClose?: () => void;
}

export default function Review({ target, onClose = closeDialog }: Props) {
  const t = useI18n();
  const r = useReviewI18n();
  const { theme } = useDocumentTheme();
  const { doc } = session.use();
  const dialog = useRef<HTMLDialogElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const answer = useRef<HTMLDivElement>(null);
  const review = useReview(doc, target);
  const { deck, failed, unsaved, card, left, total, shown, show, rate } = review;
  useModal(dialog, body);

  // El foco va a lo que acaba de aparecer: así un lector de pantalla lo dice.
  useLayoutEffect(() => {
    if (deck) (shown ? answer : body).current?.focus();
  }, [deck, shown, card, left]);

  const finished = deck !== null && !card;

  return (
    <dialog
      ref={dialog}
      className="review"
      aria-label={r.reviewCards}
      style={themeStyle(theme)}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onKeyDown={(event) => {
        if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || !card) return;
        if (event.key === '1') rate(false);
        else if (event.key === '2') rate(true);
        else if (/^( |Enter)$/.test(event.key) && !shown) {
          // En un botón, Intro y espacio lo pulsan.
          if ((event.target as Element).closest('a, button, summary')) return;
          event.preventDefault();
          show();
        }
      }}
      onClick={(event) => {
        // Los enlaces a otra parte del documento no tienen aquí a dónde ir.
        if ((event.target as Element).closest('a[href^="#"]')) event.preventDefault();
      }}
    >
      <div className="review-top">
        <strong>{card?.name || (target ? t.today : (doc?.nombre ?? t.appName))}</strong>
        {card && <span>{r.left(left)}</span>}
        <button type="button" className="button" onClick={onClose}>
          {finished || failed ? r.close : r.finish}
        </button>
      </div>
      <div
        className="review-progress"
        style={{ '--done': total > 0 ? (total - left) / total : 0 } as CSSProperties}
      />
      {unsaved && (
        <p className="review-warning" role="alert">
          {r.notSaved}
        </p>
      )}
      {deck && deck.skipped.length > 0 && (
        <p className="review-warning" role="alert">
          {r.skipped(deck.skipped.join(', '))}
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
          <div className="review-message">
            <Message review={review} />
          </div>
        )}
      </div>
      <Actions review={review} />
    </dialog>
  );
}
