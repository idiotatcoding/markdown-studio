import type { ReviewDictionary } from '../i18n/review';
import type { Card } from './loadDeck';

/** Letras escritas a mano que caben en un renglón. */
const PER_LINE = 35;
const MIN_LINES = 2;
const MAX_LINES = 8;

function element(tag: string, className: string, ...children: (Node | string)[]): HTMLElement {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

const copy = (nodes: readonly Node[]): Node[] => nodes.map((node) => node.cloneNode(true));

/** Sitio para contestar, según lo que ocupa la respuesta. */
export function linesFor(answer: readonly Node[]): number {
  const length = answer.reduce((sum, node) => sum + (node.textContent?.trim().length ?? 0), 0);
  return Math.min(MAX_LINES, Math.max(MIN_LINES, Math.ceil(length / PER_LINE) + 1));
}

const blank = (label: string) => element('p', 'exam-blank', label, element('span', ''));

/** Las preguntas con sitio para contestar y, en otra hoja, las soluciones con los mismos números. */
export function buildSheets(
  cards: readonly Card[],
  { title, solutions }: { title: string; solutions: boolean },
  r: ReviewDictionary,
): HTMLElement {
  const questions = cards.map(({ question, answer }) =>
    element(
      'li',
      '',
      element('div', 'exam-question', ...copy(question)),
      ...Array.from({ length: linesFor(answer) }, () => element('div', 'exam-line')),
    ),
  );
  const main = element(
    'main',
    'md-content',
    element(
      'section',
      'exam-sheet',
      element('h1', '', title),
      element('div', 'exam-blanks', blank(r.studentName), blank(r.date)),
      element('ol', 'exam-list', ...questions),
    ),
  );
  if (solutions) {
    const answers = cards.map(({ question, answer }) =>
      element(
        'li',
        '',
        element('div', '', ...copy(question)),
        element('div', 'exam-answer', ...copy(answer)),
      ),
    );
    main.append(
      element(
        'section',
        'exam-sheet',
        element('h1', '', r.solutionsOf(title)),
        element('ol', 'exam-list', ...answers),
      ),
    );
  }
  return main;
}
