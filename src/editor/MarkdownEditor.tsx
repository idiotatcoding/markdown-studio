import { HighlightStyle, indentUnit, syntaxHighlighting } from '@codemirror/language';
import { Compartment, EditorState, type Extension, Prec } from '@codemirror/state';
import { EditorView, keymap, placeholder, ViewPlugin, type ViewUpdate } from '@codemirror/view';
import { tags } from '@lezer/highlight';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { dictionaries } from '../i18n';
import { editorPhrases } from '../i18n/editorPhrases';
import type { Locale } from '../types';
import { activeEditor, isExternal, readOnlyEditor } from './activeEditor';
import { codeLines } from './codeLines';
import { formatKeymap } from './commands';
import { type Extras, extrasFor, gfm, gfmWith } from './markdownLanguage';
import { focusMode, typewriterMode } from './modes';
import { pendingRanges } from './pendingRanges';
import { editorSetup } from './setup';
import { slashCommands } from './slashCommands';
import { smartPaste } from './smartPaste';
import { spelling } from './spelling';
import { wikiLinkEditing } from './wikiLinks';

interface Props {
  /** Función y no valor: al reintentar tras un fallo debe leerse el texto más reciente. */
  getInitialText: () => string;
  /** Recibe cómo leer el texto, no el texto: componerlo en cada tecla es caro. */
  onChange: (read: () => string, length: number) => void;
  locale: Locale;
  dark: boolean;
  focus: boolean;
  typewriter: boolean;
  spellcheck: boolean;
  /** En tanto por ciento del habitual. */
  textSize: number;
  /** Muestra el formato y oculta las marcas de Markdown. null si no se ha pedido. */
  formatted: Extension | null;
  readOnly: boolean;
  /** Texto que se selecciona y se muestra al abrir. */
  selection: { from: number; to: number } | null;
}

/** Después del primer pintado y del renderizado inicial. */
const SEARCH_DELAY = 500;

/** Texto que explica cómo salir del editor con el teclado. */
export const EDITOR_HELP_ID = 'editor-help';

const highlight = HighlightStyle.define([
  { tag: tags.heading, fontWeight: '700' },
  { tag: tags.strong, fontWeight: '700' },
  { tag: tags.emphasis, fontStyle: 'italic' },
  { tag: tags.strikethrough, textDecoration: 'line-through' },
  // El texto de un enlace es parte de la frase. Su dirección, no.
  { tag: tags.link, color: 'var(--text)' },
  { tag: tags.monospace, fontFamily: 'var(--font-mono)', fontSize: '0.9em' },
  // Las marcas de Markdown quedan en segundo plano, también dentro de un título.
  {
    tag: [tags.processingInstruction, tags.meta, tags.url],
    color: 'var(--text-muted)',
    fontWeight: '400',
  },
  // Código: los mismos colores que las clases `tok-*` de la vista previa.
  { tag: [tags.keyword, tags.operatorKeyword, tags.modifier], color: 'var(--syntax-keyword)' },
  { tag: [tags.string, tags.regexp, tags.special(tags.string)], color: 'var(--syntax-string)' },
  { tag: [tags.number, tags.bool, tags.null, tags.atom], color: 'var(--syntax-number)' },
  { tag: tags.comment, color: 'var(--text-muted)', fontStyle: 'italic' },
  { tag: [tags.typeName, tags.className, tags.tagName], color: 'var(--syntax-type)' },
  {
    tag: [tags.definition(tags.variableName), tags.propertyName, tags.attributeName],
    color: 'var(--syntax-name)',
  },
]);

function appearance(dark: boolean, textSize: number): Extension {
  return EditorView.theme(
    {
      '&': { height: '100%', color: 'var(--text)', backgroundColor: 'var(--surface)' },
      '.cm-scroller': {
        fontFamily: 'var(--md-body-font)',
        fontSize: `${textSize}%`,
        lineHeight: '1.75',
      },
      '.cm-content': {
        '--page-margin': `max(16px, (100% - ${(540 * textSize) / 100}px) / 2)`,
        caretColor: 'var(--accent)',
        padding: '40px 0',
      },
      // El margen va en las líneas: se puede pulsar en él y la selección no lo pinta.
      '.cm-line': { padding: '0 var(--page-margin)' },
      '.cm-code': { fontFamily: 'var(--font-mono)', fontSize: '0.9em' },
      '.cm-code *': { fontSize: 'inherit' },
      '.cm-cursor': { borderLeft: '2px solid var(--accent)' },
      '.cm-placeholder': { color: 'var(--text-muted)' },
      '.cm-gutters': {
        color: 'var(--text-muted)',
        backgroundColor: 'var(--surface)',
        border: '0',
        paddingLeft: '6px',
      },
      '.cm-activeLine, .cm-activeLineGutter': { backgroundColor: 'transparent' },
      '.cm-panels': { color: 'var(--text)', backgroundColor: 'var(--surface-subtle)' },
    },
    { dark },
  );
}

const modes = (focus: boolean, typewriter: boolean, formatted: Extension | null): Extension => [
  focus ? focusMode : [],
  typewriter ? typewriterMode : [],
  formatted ?? [],
];

/** Escape y después Tab sale siempre del editor, aunque Escape cierre también una sugerencia. */
const leaveWithEscape = EditorView.domEventObservers({
  keydown: (event, view) => {
    if (event.key === 'Escape') view.setTabFocusMode(2000);
  },
  // Al volver al editor, Tab vuelve a cambiar la sangría.
  blur: (_event, view) => {
    view.setTabFocusMode(false);
  },
});

function localized(locale: Locale): Extension {
  const t = dictionaries[locale];
  return [
    EditorState.phrases.of(editorPhrases[locale]),
    EditorView.contentAttributes.of({
      'aria-label': t.editorLabel,
      'aria-describedby': EDITOR_HELP_ID,
      tabindex: '0',
    }),
    // Como nodo: con un texto, un lector de pantalla lo diría también con el documento escrito.
    placeholder(() => {
      const hint = document.createElement('span');
      hint.textContent = t.editorPlaceholder;
      return hint;
    }),
    EditorView.contentAttributes.of(({ state }): Record<string, string> =>
      state.doc.length > 0 ? {} : { 'aria-placeholder': t.editorPlaceholder },
    ),
    slashCommands(locale),
    smartPaste(locale),
  ];
}

function changedLines({ state, changes }: ViewUpdate): string {
  const lines: string[] = [];
  changes.iterChangedRanges((_fromA, _toA, from, to) => {
    lines.push(state.sliceDoc(state.doc.lineAt(from).from, state.doc.lineAt(to).to));
  });
  return lines.join('\n');
}

/** Amplía la gramática la primera vez que el documento usa HTML o bloques de código. */
function grammarsOnDemand(language: Compartment): Extension {
  return ViewPlugin.define((view) => {
    let destroyed = false;
    let loading = false;
    let failed = false;
    let loaded: Extras = { html: false, code: false };
    const check = (text = view.state.doc.toString()) => {
      if (loading || (loaded.html && loaded.code)) return;
      const needed = extrasFor(text);
      const next = { html: loaded.html || needed.html, code: loaded.code || needed.code };
      if (next.html === loaded.html && next.code === loaded.code) return;
      loading = true;
      failed = false;
      gfmWith(next).then(
        (support) => {
          loading = false;
          if (destroyed) return;
          loaded = next;
          view.dispatch({ effects: language.reconfigure(support) });
          check(); // Puede haber aparecido lo otro durante la descarga.
        },
        () => {
          loading = false;
          failed = true; // Sin red: se reintenta con el siguiente cambio.
        },
      );
    };
    check();
    return {
      update: (update) => {
        // Solo las líneas cambiadas: el resto ya se miró.
        if (update.docChanged && !loading) check(failed ? undefined : changedLines(update));
      },
      destroy: () => {
        destroyed = true;
      },
    };
  });
}

/** Descarga la búsqueda en cuanto el editor está listo o, si se pide antes, al pulsar `Mod-f`. */
function searchOnDemand(tools: Compartment): Extension {
  let loading: Promise<typeof import('./searchTools') | null> | null = null;
  const install = (view: EditorView) => {
    loading ??= import('./searchTools').then(
      (module) => {
        if (view.dom.isConnected) {
          view.dispatch({ effects: tools.reconfigure(module.searchTools) });
        }
        return module;
      },
      () => {
        loading = null; // Sin red: se reintenta al pulsar el atajo.
        return null;
      },
    );
    return loading;
  };
  return [
    tools.of([]),
    ViewPlugin.define((view) => {
      const timer = setTimeout(() => void install(view), SEARCH_DELAY);
      return {
        destroy: () => {
          clearTimeout(timer);
        },
      };
    }),
    // Con la búsqueda instalada, su propio atajo va antes.
    Prec.lowest(
      keymap.of([
        {
          key: 'Mod-f',
          run: (view) => {
            void install(view).then((module) => module?.openSearchPanel(view));
            return true;
          },
        },
      ]),
    ),
  ];
}

const createCompartments = () => ({
  locale: new Compartment(),
  appearance: new Compartment(),
  language: new Compartment(),
  modes: new Compartment(),
  spelling: new Compartment(),
  readOnly: new Compartment(),
  search: new Compartment(),
});

type Compartments = ReturnType<typeof createCompartments>;

function createState(props: Props, compartments: Compartments, text: string): EditorState {
  const { onChange, locale, dark, focus, typewriter, spellcheck, textSize, formatted, readOnly, selection } =
    props;
  return EditorState.create({
    doc: text,
    ...(selection ? { selection: { anchor: selection.from, head: selection.to } } : {}),
    extensions: [
      Prec.high(keymap.of(formatKeymap)),
      editorSetup,
      searchOnDemand(compartments.search),
      // Con cuatro espacios, cualquier lista queda anidada, también las numeradas.
      indentUnit.of('    '),
      leaveWithEscape,
      activeEditor,
      pendingRanges,
      wikiLinkEditing,
      compartments.language.of(gfm()),
      grammarsOnDemand(compartments.language),
      syntaxHighlighting(highlight),
      codeLines,
      EditorView.lineWrapping,
      compartments.locale.of(localized(locale)),
      compartments.appearance.of(appearance(dark, textSize)),
      compartments.modes.of(modes(focus, typewriter, formatted)),
      compartments.spelling.of(spelling(spellcheck)),
      compartments.readOnly.of(readOnly ? readOnlyEditor : []),
      EditorView.updateListener.of((update) => {
        // Lo que viene del almacenamiento ya está en el borrador.
        if (!update.docChanged || update.transactions.every(isExternal)) return;
        const { doc } = update.state;
        onChange(() => doc.toString(), doc.length);
      }),
    ],
  });
}

/** Lo que cuesta analizar el texto se hace al renderizar, en otra tarea que la creación de la vista. */
function prepare(props: Props) {
  const compartments = createCompartments();
  const text = props.getInitialText();
  return { props, compartments, text, state: createState(props, compartments, text) };
}

/** No controlado: CodeMirror es dueño del texto y avisa de cada cambio. */
export function MarkdownEditor(props: Props) {
  const { locale, dark, focus, typewriter, spellcheck, textSize, formatted, readOnly } = props;
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView>(null);
  const fresh = useRef(false);
  // Solo se usa al montar; los cambios posteriores llegan por los Compartment.
  const [initial] = useState(() => prepare(props));
  const { compartments } = initial;

  // Con useEffect, el editor saldría un fotograma después que el resto de la interfaz.
  useLayoutEffect(() => {
    if (!host.current) return;
    const { props, text, state } = initial;
    const { getInitialText, selection } = props;
    // Otra pestaña puede haber cambiado el texto entre el renderizado y este momento.
    const latest = getInitialText();
    const editor = new EditorView({
      parent: host.current,
      state: latest === text ? state : createState(props, initial.compartments, latest),
    });
    view.current = editor;
    // Con la letra del tema cambia el alto de las líneas, y CodeMirror no se entera.
    const measure = () => {
      editor.requestMeasure();
    };
    // jsdom no tiene fuentes.
    const fonts = document.fonts as FontFaceSet | undefined;
    fonts?.addEventListener('loadingdone', measure);
    if (selection) {
      editor.dispatch({ effects: EditorView.scrollIntoView(selection.from, { y: 'center' }) });
    }
    fresh.current = true;
    return () => {
      fonts?.removeEventListener('loadingdone', measure);
      editor.destroy();
      view.current = null;
    };
  }, [initial]);

  useEffect(() => {
    if (fresh.current) {
      fresh.current = false; // Se acaba de crear con estos mismos valores.
      return;
    }
    view.current?.dispatch({
      effects: [
        compartments.locale.reconfigure(localized(locale)),
        compartments.appearance.reconfigure(appearance(dark, textSize)),
        compartments.modes.reconfigure(modes(focus, typewriter, formatted)),
        compartments.spelling.reconfigure(spelling(spellcheck)),
        compartments.readOnly.reconfigure(readOnly ? readOnlyEditor : []),
      ],
    });
  }, [compartments, locale, dark, focus, typewriter, spellcheck, textSize, formatted, readOnly]);

  return <div ref={host} className="editor-host" />;
}
