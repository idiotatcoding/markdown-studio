import { EditorView } from '@codemirror/view';
import { useEffect, useState } from 'react';
import { getEditor } from '../editor/activeEditor';
import { goToAnchor } from '../preview/anchor';
import { headingsOf } from '../renderer/analysis';
import { draftLength, getDraftText, subscribeDraft } from '../state/draft';
import { onPause } from '../state/onPause';
import type { Heading } from '../types';

/** Índice del documento abierto. null mientras se lee la primera vez. */
export function useHeadings(): { headings: Heading[] | null; failed: boolean } {
  const [state, setState] = useState<{ headings: Heading[] | null; failed: boolean }>({
    headings: null,
    failed: false,
  });
  useEffect(() => {
    let last = 0;
    const read = () => {
      const own = ++last;
      headingsOf(getDraftText()).then(
        (headings) => {
          if (own === last) setState({ headings, failed: false });
        },
        () => {
          if (own === last) setState(({ headings }) => ({ headings, failed: true }));
        },
      );
    };
    read();
    const { run, stop } = onPause(read, draftLength);
    const unsubscribe = subscribeDraft(run);
    return () => {
      last = -1;
      stop();
      unsubscribe();
    };
  }, []);
  return state;
}

/** Lleva a un encabezado en el editor o, si solo se ve la vista previa, en ella. */
export function goToHeading({ line, slug }: Heading): void {
  // Tras cerrar la ventana, que antes devuelve el foco a otro sitio.
  requestAnimationFrame(() => {
    const { view } = getEditor();
    if (view && !view.dom.closest('[hidden]')) {
      const { from } = view.state.doc.line(Math.min(line + 1, view.state.doc.lines));
      view.dispatch({
        selection: { anchor: from },
        effects: EditorView.scrollIntoView(from, { y: 'start' }),
      });
      view.focus();
      return;
    }
    const pane = document.querySelector('.pane-preview:not([hidden])');
    if (pane) goToAnchor(pane, slug);
  });
}
