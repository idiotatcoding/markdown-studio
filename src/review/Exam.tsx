import { type SyntheticEvent, useEffect, useId, useRef, useState } from 'react';
import { DEFAULT_THEME, MAX_NAME } from '../documents/model';
import { session } from '../documents/session';
import { useI18n } from '../i18n';
import { useReviewI18n } from '../i18n/review';
import { usePreferences } from '../state/preferences';
import { customThemes } from '../themes/library';
import { resolveTheme } from '../themes/presets';
import type { DocumentId } from '../types';
import './exam.css';
import { printExam } from './printExam';
import { NoDecks } from './NoDecks';
import type { TodayDeck } from './decks';
import { useDecks } from './useDecks';

const DEFAULT_COUNT = 10;

function ExamForm({ decks }: { decks: readonly TodayDeck[] }) {
  const t = useI18n();
  const r = useReviewI18n();
  const id = useId();
  const { locale } = usePreferences();
  const { doc } = session.use();
  const custom = customThemes.use() ?? [];
  const [chosen, setChosen] = useState<ReadonlySet<DocumentId>>(() => {
    const open = decks.filter((deck) => deck.doc.id === doc?.id);
    return new Set((open.length > 0 ? open : decks).map((deck) => deck.doc.id));
  });
  const [title, setTitle] = useState(r.exam);
  const [count, setCount] = useState(String(DEFAULT_COUNT));
  const [solutions, setSolutions] = useState(true);
  const [running, setRunning] = useState(false);
  const [failure, setFailure] = useState('');
  const job = useRef<AbortController>(null);
  // Al cerrar la ventana se cancela.
  useEffect(() => () => job.current?.abort(), []);

  // Se puede borrar o editar un documento en otra pestaña con la ventana abierta.
  const selected = decks.filter((deck) => chosen.has(deck.doc.id));
  const total = selected.reduce((sum, deck) => sum + deck.total, 0);

  const submit = (event: SyntheticEvent) => {
    event.preventDefault();
    if (job.current) {
      job.current.abort();
      return;
    }
    if (selected.length === 0) {
      setFailure(r.chooseDocument);
      return;
    }
    const controller = new AbortController();
    job.current = controller;
    setFailure('');
    setRunning(true);
    printExam({
      docIds: selected.map((deck) => deck.doc.id),
      title: title.trim() || r.exam,
      count: Number(count),
      solutions,
      locale,
      theme: resolveTheme(doc?.temaId ?? DEFAULT_THEME, custom),
      signal: controller.signal,
    })
      .then(
        (skipped) => {
          if (skipped.length > 0) setFailure(r.skipped(skipped.join(', ')));
        },
        () => {
          if (!controller.signal.aborted) setFailure(r.examFailed);
        },
      )
      .finally(() => {
        job.current = null;
        setRunning(false);
      });
  };

  return (
    <form className="form" onSubmit={submit}>
      <fieldset className="exam-decks" disabled={running}>
        <legend>{t.documents}</legend>
        {decks.map((deck) => (
          <label key={deck.doc.id}>
            <input
              type="checkbox"
              checked={chosen.has(deck.doc.id)}
              onChange={(event) => {
                const next = new Set(chosen);
                if (event.target.checked) next.add(deck.doc.id);
                else next.delete(deck.doc.id);
                setChosen(next);
                setFailure('');
              }}
            />
            <span>
              {deck.doc.nombre} {deck.doc.carpeta && <small>{deck.doc.carpeta}</small>}
            </span>{' '}
            <span className="exam-count">{r.cards(deck.total)}</span>
          </label>
        ))}
      </fieldset>
      <label htmlFor={`${id}-title`}>{r.examTitle}</label>
      <input
        id={`${id}-title`}
        className="input"
        autoComplete="off"
        maxLength={MAX_NAME}
        disabled={running}
        value={title}
        onChange={(event) => {
          setTitle(event.target.value);
        }}
      />
      <label htmlFor={`${id}-count`}>{r.questionCount}</label>
      <input
        id={`${id}-count`}
        className="input"
        type="number"
        inputMode="numeric"
        min={1}
        required
        disabled={running}
        value={count}
        aria-describedby={`${id}-hint`}
        onChange={(event) => {
          setCount(event.target.value);
        }}
      />
      <p id={`${id}-hint`} className="hint">
        {r.countHint(total)}
      </p>
      <div className="options">
        <label>
          <input
            type="checkbox"
            checked={solutions}
            disabled={running}
            onChange={(event) => {
              setSolutions(event.target.checked);
            }}
          />
          {r.withSolutions}
        </label>
      </div>
      <p role="status" className={running ? undefined : 'visually-hidden'}>
        {running && `${r.preparing}...`}
      </p>
      {failure && <p role="alert">{failure}</p>}
      <div className="dialog-actions">
        {/* El mismo botón imprime y cancela: el foco no se pierde. */}
        <button type="submit" className="button button-primary">
          {running ? t.cancel : r.printExam}
        </button>
      </div>
    </form>
  );
}

/** Una hoja con preguntas sacadas de las tarjetas, y otra con las soluciones, para imprimir. */
export default function Exam() {
  const found = useDecks();
  if (found === null || found === 'failed' || found.decks.length === 0) {
    return <NoDecks found={found} />;
  }
  return <ExamForm decks={found.decks} />;
}
