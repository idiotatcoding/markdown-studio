import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { Compartment, EditorState, type Extension } from '@codemirror/state';
import { EditorView, placeholder, ViewPlugin } from '@codemirror/view';
import { tags } from '@lezer/highlight';
import { basicSetup } from 'codemirror';
import { useEffect, useRef } from 'react';
import { dictionaries } from '../i18n';
import { editorPhrases } from '../i18n/editorPhrases';
import type { Locale } from '../types';
import { containsHtml, gfm, gfmWithHtml } from './markdownLanguage';

interface Props {
  /** Función y no valor: al reintentar tras un fallo debe leerse el texto más reciente. */
  getInitialText: () => string;
  onChange: (text: string) => void;
  locale: Locale;
  dark: boolean;
}

const highlight = HighlightStyle.define([
  { tag: tags.heading, color: 'var(--syntax-heading)', fontWeight: '700' },
  { tag: tags.strong, fontWeight: '700' },
  { tag: tags.emphasis, fontStyle: 'italic' },
  { tag: tags.strikethrough, textDecoration: 'line-through' },
  { tag: [tags.link, tags.url], color: 'var(--syntax-link)' },
  { tag: tags.monospace, color: 'var(--syntax-code)' },
  { tag: [tags.quote, tags.processingInstruction, tags.meta], color: 'var(--text-muted)' },
]);

function appearance(dark: boolean): Extension {
  return EditorView.theme(
    {
      '&': { height: '100%', color: 'var(--text)', backgroundColor: 'var(--surface)' },
      '.cm-scroller': { fontFamily: 'var(--font-mono)', lineHeight: '1.65' },
      '.cm-content': { caretColor: 'var(--accent)', padding: '16px 0' },
      '.cm-cursor': { borderLeftColor: 'var(--accent)' },
      '.cm-placeholder': { color: 'var(--text-muted)' },
      '.cm-gutters': {
        color: 'var(--text-muted)',
        backgroundColor: 'var(--surface)',
        borderRight: '1px solid var(--border)',
      },
      '.cm-activeLine, .cm-activeLineGutter': { backgroundColor: 'var(--active-line)' },
      '.cm-panels': { color: 'var(--text)', backgroundColor: 'var(--surface-subtle)' },
    },
    { dark },
  );
}

function localized(locale: Locale): Extension {
  const t = dictionaries[locale];
  return [
    EditorState.phrases.of(editorPhrases[locale]),
    EditorView.contentAttributes.of({ 'aria-label': t.editorLabel }),
    placeholder(t.editorPlaceholder),
  ];
}

/** Cambia a la gramática con HTML la primera vez que el documento lo necesita. */
function htmlOnDemand(language: Compartment): Extension {
  let requested = false;
  return ViewPlugin.define((view) => {
    let destroyed = false;
    const check = () => {
      if (requested || !containsHtml(view.state.doc.toString())) return;
      requested = true;
      gfmWithHtml().then(
        (support) => {
          if (!destroyed) view.dispatch({ effects: language.reconfigure(support) });
        },
        () => {
          requested = false; // Sin red: se reintenta con el siguiente cambio.
        },
      );
    };
    check();
    return {
      update: (update) => {
        if (update.docChanged) check();
      },
      destroy: () => {
        destroyed = true;
      },
    };
  });
}

/** No controlado: CodeMirror es dueño del texto y avisa de cada cambio. */
export function MarkdownEditor({ getInitialText, onChange, locale, dark }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView>(null);
  // Solo se leen al montar; los cambios posteriores llegan por los Compartment.
  const initial = useRef({ getInitialText, onChange, locale, dark });
  const compartments = useRef({
    locale: new Compartment(),
    appearance: new Compartment(),
    language: new Compartment(),
  });

  useEffect(() => {
    if (!host.current) return;
    const { getInitialText, onChange, locale, dark } = initial.current;
    const editor = new EditorView({
      parent: host.current,
      doc: getInitialText(),
      extensions: [
        basicSetup,
        compartments.current.language.of(gfm()),
        htmlOnDemand(compartments.current.language),
        syntaxHighlighting(highlight),
        EditorView.lineWrapping,
        compartments.current.locale.of(localized(locale)),
        compartments.current.appearance.of(appearance(dark)),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) onChange(update.state.doc.toString());
        }),
      ],
    });
    view.current = editor;
    return () => {
      editor.destroy();
      view.current = null;
    };
  }, []);

  useEffect(() => {
    view.current?.dispatch({
      effects: [
        compartments.current.locale.reconfigure(localized(locale)),
        compartments.current.appearance.reconfigure(appearance(dark)),
      ],
    });
  }, [locale, dark]);

  return <div ref={host} className="editor-host" />;
}
