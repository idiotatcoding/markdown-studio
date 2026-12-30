import type { Completion, CompletionSource } from '@codemirror/autocomplete';
import { markdownLanguage } from '@codemirror/lang-markdown';
import { syntaxTree } from '@codemirror/language';
import type { EditorState, Extension } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';
import { dictionaries } from '../i18n';
import { notify } from '../state/notice';
import type { Locale } from '../types';
import { insertBlock } from './commands';
import { pickImages } from './insertImages';
import { replaceSelectionLater } from './pendingRanges';
import type { TemplateId } from './templates';

/** ¿Está la posición dentro de código, donde el texto se deja tal cual? */
export function inCode(state: EditorState, position: number): boolean {
  let node = syntaxTree(state).resolveInner(position, -1);
  for (;;) {
    if (/^(FencedCode|CodeBlock|InlineCode)$/.test(node.name)) return true;
    if (!node.parent) return false;
    node = node.parent;
  }
}

export function tableText(locale: Locale): string {
  const { column } = dictionaries[locale];
  const header = `| ${column} 1 | ${column} 2 |`;
  const cells = column.length + 2;
  const row = (char: string) => `| ${char.repeat(cells)} | ${char.repeat(cells)} |`;
  return `${header}\n${row('-')}\n${row(' ')}`;
}

function commands(locale: Locale): Completion[] {
  const { slash, slashTemplates, templates } = dictionaries[locale];

  /** `|` marca dónde queda el cursor. */
  const block = (name: { label: string; detail: string }, template: string): Completion => ({
    ...name,
    type: 'text',
    apply: (view: EditorView, _completion: Completion, from: number, to: number) => {
      const cursor = template.indexOf('\u0000');
      insertBlock(
        view,
        { from, to },
        template.replace('\u0000', ''),
        cursor === -1 ? undefined : cursor,
      );
    },
  });

  const template = (id: TemplateId): Completion => ({
    label: slashTemplates[id],
    detail: templates[id],
    type: 'text',
    apply: (view, _completion, from, to) => {
      view.dispatch({ changes: { from, to }, userEvent: 'input.complete' });
      const text = import('./templates').then(
        ({ templateText }) => templateText(id, locale),
        () => {
          notify(dictionaries[locale].loadFailed);
          return null;
        },
      );
      void replaceSelectionLater(view, text);
    },
  });

  const image: Completion = {
    ...slash.image,
    type: 'text',
    apply: (view, _completion, from, to) => {
      view.dispatch({ changes: { from, to }, userEvent: 'input.complete' });
      pickImages(view);
    },
  };

  const callout = (kind: string) => `> [!${kind}]\n> \u0000`;
  return [
    block(slash.table, tableText(locale)),
    block(slash.code, '```\u0000\n\n```'),
    block(slash.task, '- [ ] \u0000'),
    block(slash.card, '\u0000 :: '),
    block(slash.rule, '---'),
    image,
    block(slash.note, callout('NOTE')),
    block(slash.tip, callout('TIP')),
    block(slash.important, callout('IMPORTANT')),
    block(slash.warning, callout('WARNING')),
    block(slash.caution, callout('CAUTION')),
    block(slash.math, '$$\n\u0000\n$$'),
    block(slash.mermaid, '```mermaid\nflowchart LR\n  A[\u0000] --> B\n```'),
    ...(Object.keys(templates) as TemplateId[]).map(template),
  ];
}

/** `/` al principio de una línea abre la lista de bloques. */
export function slashCommands(locale: Locale): Extension {
  const options = commands(locale);
  const source: CompletionSource = (context) => {
    const match = context.matchBefore(/^\s*\/[\p{L}-]*$/u);
    if (!match || inCode(context.state, context.pos)) return null;
    const from = match.from + match.text.indexOf('/');
    return { from, options, validFor: /^\/[\p{L}-]*$/u };
  };
  return markdownLanguage.data.of({ autocomplete: source });
}
