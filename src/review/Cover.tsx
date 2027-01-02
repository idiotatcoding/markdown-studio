import { type CSSProperties, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { session } from '../documents/session';
import { buildContent } from '../export/blocks';
import { useI18n } from '../i18n';
import { useReviewI18n } from '../i18n/review';
import { hashOf } from '../preview/anchor';
import { closeDialog } from '../state/dialog';
import { getDraftText } from '../state/draft';
import { usePreferences } from '../state/preferences';
import '../themes/install';
import { useDocumentTheme } from '../themes/useDocumentTheme';
import { scaleText, themeStyle } from '../themes/variables';
import { useModal } from '../ui/useModal';
import { findWords, nextCovered, spoken } from './coverWords';
import './review.css';
import './cover.css';

interface Content {
  nodes: Node[];
  words: HTMLElement[];
}

const allOf = ({ words }: Content): ReadonlySet<number> => new Set(words.keys());

/** El documento abierto, dibujado una vez, y qué textos siguen tapados. */
function useCover() {
  const { locale } = usePreferences();
  const { theme } = useDocumentTheme();
  const [content, setContent] = useState<Content | null>(null);
  const [failed, setFailed] = useState(false);
  const [covered, setCovered] = useState<ReadonlySet<number>>(new Set());
  /** El último que se ha tocado: se sigue desde él. */
  const [last, setLast] = useState(-1);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    buildContent({
      markdown: getDraftText(),
      locale,
      theme,
      target: 'print',
      screen: true,
      signal,
      onProgress: () => undefined,
    }).then(
      ({ main }) => {
        const words = findWords(main);
        const ready = { nodes: [...main.childNodes], words };
        setContent(ready);
        setCovered(allOf(ready));
      },
      () => {
        if (!signal.aborted) setFailed(true);
      },
    );
    return () => {
      controller.abort();
    };
    // Con el texto y el tema de cuando se abre: cambiarlos a mitad empezaría de nuevo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return {
    content,
    failed,
    covered,
    next: nextCovered(covered, last),
    toggle: (index: number) => {
      const changed = new Set(covered);
      if (!changed.delete(index)) changed.add(index);
      setCovered(changed);
      setLast(index);
    },
    coverAll: () => {
      if (content) setCovered(allOf(content));
      setLast(-1);
    },
    uncoverAll: () => {
      setCovered(new Set());
    },
  };
}

function isVisible(word: Element, body: Element): boolean {
  const { top, bottom } = word.getBoundingClientRect();
  const view = body.getBoundingClientRect();
  return top <= view.bottom && bottom >= view.top;
}

/** Un enlace a otra parte del documento lleva a ella sin salir del repaso. */
function followInside(link: Element, root: Element): void {
  const target = root.querySelector<HTMLElement>(`#${CSS.escape(hashOf(link))}`);
  if (!target) return;
  if (!target.matches('a, button, input')) target.tabIndex = -1;
  target.scrollIntoView({ block: 'start' });
  target.focus({ preventScroll: true });
}

export default function Cover() {
  const t = useI18n();
  const r = useReviewI18n();
  const { textSize } = usePreferences();
  const { theme } = useDocumentTheme();
  const { doc } = session.use();
  const dialog = useRef<HTMLDialogElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const main = useRef<HTMLButtonElement>(null);
  const [said, setSaid] = useState('');
  const { content, failed, covered, next, toggle, coverAll, uncoverAll } = useCover();
  const style = useMemo(() => themeStyle(scaleText(theme, textSize)), [theme, textSize]);
  useModal(dialog, body);

  useLayoutEffect(() => {
    if (content) page.current?.replaceChildren(...content.nodes);
  }, [content]);

  const total = content?.words.length ?? 0;
  useLayoutEffect(() => {
    content?.words.forEach((word, index) => {
      const hidden = covered.has(index);
      word.classList.toggle('is-covered', hidden);
      word.classList.toggle('is-next', index === next);
      // Un botón con solo una fórmula o una imagen no toma su nombre del contenido en todas partes.
      const drawn = word.querySelector('.katex, img') !== null;
      if (hidden) word.setAttribute('aria-label', r.covered(index + 1, total));
      else if (drawn) word.setAttribute('aria-label', spoken(word));
      else word.removeAttribute('aria-label');
    });
  }, [content, covered, next, total, r]);

  const press = (index: number) => {
    const word = content?.words[index];
    if (!word) return;
    setSaid(
      covered.has(index) ? r.uncovered(index + 1, total, spoken(word)) : r.covered(index + 1, total),
    );
    toggle(index);
  };

  const pressNext = () => {
    const word = next === undefined ? undefined : content?.words[next];
    if (!word || !body.current || next === undefined) return;
    if (isVisible(word, body.current)) {
      press(next);
      word.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    } else {
      // Primero se lee lo que tiene alrededor: destaparla sin verla no sirve para recordar.
      word.scrollIntoView({ block: 'center' });
      setSaid(r.covered(next + 1, total));
    }
  };

  const wordAt = (target: EventTarget) => {
    const word = (target as Element).closest<HTMLElement>('.cover-word');
    return word && content ? content.words.indexOf(word) : -1;
  };

  const left = covered.size;
  return (
    <dialog
      ref={dialog}
      className="review"
      aria-label={t.coverReview}
      style={style}
      onCancel={(event) => {
        event.preventDefault();
        closeDialog();
      }}
      onKeyDown={(event) => {
        if (event.ctrlKey || event.metaKey || event.altKey || !/^( |Enter)$/.test(event.key)) return;
        const index = wordAt(event.target);
        if (index < 0) return;
        event.preventDefault();
        if (!event.repeat) press(index);
      }}
      onClick={(event) => {
        const link = (event.target as Element).closest('a[href^="#"]');
        if (link) {
          event.preventDefault();
          if (page.current) followInside(link, page.current);
          return;
        }
        const index = wordAt(event.target);
        if (index >= 0) press(index);
      }}
    >
      <div className="review-top">
        <strong>{doc?.nombre ?? t.appName}</strong>
        {total > 0 && <span>{left > 0 ? r.left(left) : r.allUncovered}</span>}
        <button type="button" className="button" onClick={closeDialog}>
          {total > 0 && left > 0 ? r.finish : r.close}
        </button>
      </div>
      <div
        className="review-progress"
        style={{ '--done': total > 0 ? (total - left) / total : 0 } as CSSProperties}
      />
      <p className="visually-hidden" role="status">
        {said}
      </p>
      <div ref={body} className="review-body cover-body" tabIndex={-1}>
        {content && total > 0 ? (
          <div ref={page} className="md-content" data-design={theme.design} />
        ) : (
          <div className="review-message">
            {failed ? (
              <p role="alert">{r.coverFailed}</p>
            ) : content ? (
              <>
                <p>{r.noBold}</p>
                <p>
                  <code>{r.boldExample}</code>
                </p>
              </>
            ) : (
              <p role="status">{`${r.coverPreparing}...`}</p>
            )}
          </div>
        )}
      </div>
      {total > 0 && (
        <div className="review-actions">
          {left > 0 && (
            <button
              type="button"
              className="button"
              onClick={() => {
                uncoverAll();
                setSaid(r.allUncovered);
                // Este botón desaparece: el foco pasa al que queda.
                main.current?.focus();
              }}
            >
              {r.uncoverAll}
            </button>
          )}
          <button
            ref={main}
            type="button"
            className="button button-primary"
            onClick={() => {
              if (left > 0) {
                pressNext();
                return;
              }
              coverAll();
              setSaid(r.left(total));
              body.current?.scrollTo({ top: 0 });
            }}
          >
            {left > 0 ? r.uncoverNext : r.coverAll}
          </button>
        </div>
      )}
    </dialog>
  );
}
