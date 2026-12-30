import { syntaxTree } from '@codemirror/language';
import type { EditorView } from '@codemirror/view';
import type { ReactNode } from 'react';
import { useReadOnly } from '../documents/session';
import { focusEditor, getEditor } from '../editor/activeEditor';
import {
  appendBlock,
  insertLink,
  toggleHeading,
  toggleInline,
  toggleList,
  toggleQuote,
} from '../editor/commands';
import { tableText } from '../editor/slashCommands';
import { type ClassroomDictionary, useClassroomI18n } from '../i18n/classroom';
import { closeDialog } from '../state/dialog';
import { setPreferences, usePreferences } from '../state/preferences';
import { useMediaQuery } from '../state/useMediaQuery';
import type { Locale } from '../types';
import { shortcut } from '../ui/keys';
import './cheatSheet.css';

interface Cheat {
  /** Lo que se escribe. */
  code: string;
  label: ReactNode;
  run: (view: EditorView) => void;
}

/** Pone el texto en el cursor y deja seleccionado lo que hay que cambiar. */
function insertText(view: EditorView, text: string, selected: string): void {
  const { from, to } = view.state.selection.main;
  const anchor = from + text.indexOf(selected);
  view.dispatch({
    changes: { from, to, insert: text },
    selection: { anchor, head: anchor + selected.length },
    userEvent: 'input.complete',
    scrollIntoView: true,
  });
}

/** La marca, en el cursor, y su texto, al final del documento. */
function insertFootnote(view: EditorView, text: string): void {
  const { doc, selection } = view.state;
  const used = [...doc.toString().matchAll(/\[\^(\d+)\]/g)].map(([, number]) => Number(number));
  const mark = `[^${Math.max(0, ...used) + 1}]`;
  const at = selection.main.to;
  const last = doc.line(doc.lines).text;
  const gap = last === '' ? '\n' : '\n\n';
  const definition = `${gap}${mark}: ${text}\n`;
  // Queda seleccionado el texto de la nota, que es lo que falta por escribir.
  const anchor = doc.length + mark.length + gap.length + mark.length + 2;
  view.dispatch({
    changes: [
      { from: at, insert: mark },
      { from: doc.length, insert: definition },
    ],
    selection: { anchor, head: anchor + text.length },
    userEvent: 'input.complete',
    scrollIntoView: true,
  });
}

function sections(c: ClassroomDictionary, locale: Locale): { title: string; cheats: Cheat[] }[] {
  const { cheats: name, samples: s } = c;
  const inline = (marker: string, label: ReactNode, text = s.text): Cheat => ({
    code: `${marker}${text}${marker}`,
    label,
    run: (view) => {
      if (view.state.selection.main.empty) insertText(view, `${marker}${text}${marker}`, text);
      else toggleInline(view, marker);
    },
  });
  const block = (code: string, label: string, text = code, cursor?: number): Cheat => ({
    code,
    label,
    run: (view) => {
      appendBlock(view, text, cursor);
    },
  });
  const heading = (level: number, text: string, label: string): Cheat => ({
    code: `${'#'.repeat(level)} ${text}`,
    label,
    run: (view) => {
      toggleHeading(view, level);
    },
  });
  const list = (code: string, label: string, kind: Parameters<typeof toggleList>[1]): Cheat => ({
    code,
    label,
    run: (view) => {
      toggleList(view, kind);
    },
  });
  return [
    {
      title: c.sections.text,
      cheats: [
        inline('**', <strong>{name.bold}</strong>),
        inline('*', <em>{name.italic}</em>),
        inline('~~', <s>{name.strike}</s>),
        inline('`', <code>{name.code}</code>),
        { code: `[${s.text}](https://...)`, label: name.link, run: insertLink },
        {
          code: `[[${s.document}]]`,
          label: name.document,
          run: (view) => {
            insertText(view, `[[${s.document}]]`, s.document);
          },
        },
        {
          code: `![${s.text}](https://...)`,
          label: name.image,
          run: (view) => {
            insertLink(view, true);
          },
        },
        inline('$', name.formula, 'x^2'),
        {
          code: `${s.text}[^1]`,
          label: name.footnote,
          run: (view) => {
            insertFootnote(view, s.noteText);
          },
        },
      ],
    },
    {
      title: c.sections.lines,
      cheats: [
        heading(1, s.title, name.title),
        heading(2, s.section, name.section),
        heading(3, s.subsection, name.subsection),
        list(`- ${s.item}`, name.bullet, 'bullet'),
        list(`1. ${s.item}`, name.ordered, 'ordered'),
        list(`- [ ] ${s.task}`, name.task, 'task'),
        { code: `> ${s.quote}`, label: name.quote, run: toggleQuote },
      ],
    },
    {
      title: c.sections.blocks,
      cheats: [
        block('| A | B |\n| - | - |\n| 1 | 2 |', name.table, tableText(locale)),
        block('```python\nprint(1)\n```', name.codeBlock),
        block(`> [!NOTE]\n> ${s.callout}`, name.callout),
        block(`${s.question} :: ${s.answer}`, name.card),
        block('$$\nx = \\frac{a}{b}\n$$', name.formulaBlock),
        block(
          `\`\`\`mermaid\nflowchart LR\n  A[${s.start}] --> B[${s.end}]\n\`\`\``,
          name.diagram,
        ),
        block('---', name.rule),
      ],
    },
  ];
}

/** Dentro de un bloque de código, lo que se inserte no tendría efecto: va detrás. */
function leaveCode(view: EditorView): void {
  const { state } = view;
  let node = syntaxTree(state).resolveInner(state.selection.main.head, -1);
  while (node.parent && node.name !== 'FencedCode') node = node.parent;
  if (node.name !== 'FencedCode') return;
  const end = state.doc.lineAt(node.to).to;
  view.dispatch({ changes: { from: end, insert: '\n\n' }, selection: { anchor: end + 2 } });
}

export default function CheatSheet() {
  const c = useClassroomI18n();
  const { locale, viewMode } = usePreferences();
  const readOnly = useReadOnly();
  const keyboard = !useMediaQuery('(pointer: coarse)');

  const use = ({ run }: Cheat) => {
    const { view } = getEditor();
    if (!view) return;
    closeDialog();
    if (viewMode === 'preview') setPreferences({ viewMode: 'split' });
    leaveCode(view);
    run(view);
    focusEditor();
  };
  const keys = [
    [shortcut('K'), c.keys.commands],
    [shortcut('P'), c.keys.documents],
    [shortcut('Shift+F'), c.keys.search],
    [shortcut('O'), c.keys.outline],
    [shortcut('B'), c.keys.bold],
    [shortcut('I'), c.keys.italic],
    [shortcut('E'), c.keys.view],
    [shortcut('Z'), c.keys.undo],
    [shortcut('S'), c.keys.save],
  ];
  return (
    <div className="cheat-sheet">
      <p className="hint">{readOnly ? c.readOnlyHint : c.insertHint}</p>
      {sections(c, locale).map(({ title, cheats }) => (
        <section key={title} aria-label={title}>
          <h3>{title}</h3>
          <ul>
            {cheats.map((cheat) => (
              <li key={cheat.code}>
                <button
                  type="button"
                  className="cheat"
                  disabled={readOnly}
                  onClick={() => {
                    use(cheat);
                  }}
                >
                  <span>{cheat.label}</span>
                  <code>{cheat.code}</code>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p className="hint">{c.calloutHint}</p>
      <p className="hint">{c.slashHint}</p>
      {keyboard && (
        <section aria-label={c.sections.keys}>
          <h3>{c.sections.keys}</h3>
          <dl>
            {keys.map(([key, label]) => (
              <div key={key}>
                <dt>{label}</dt>
                <dd>
                  <kbd>{key}</kbd>
                </dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </div>
  );
}
