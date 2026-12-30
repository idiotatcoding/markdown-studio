import type { MarkdownIt, StateCore, Token } from 'markdown-it';

const SEPARATOR = ' :: ';

/** Lo que identifica a una pregunta: su texto, aunque cambie de formato. */
const textOf = (tokens: readonly Token[]): string =>
  tokens
    .map(({ content }) => content)
    .join('')
    .replace(/\s+/g, ' ')
    .trim();

const hasContent = (tokens: readonly Token[]): boolean =>
  textOf(tokens) !== '' || tokens.some(({ type }) => type === 'image');

function copy(state: StateCore, token: Token, content: string): Token {
  const next = new state.Token(token.type, token.tag, token.nesting);
  next.level = token.level;
  next.content = content;
  return next;
}

/** Parte una línea por su primer separador. Dentro de negrita, de un enlace o de código no cuenta. */
function splitLine(state: StateCore, line: Token[]): { question: Token[]; answer: Token[] } | null {
  const at = line.findIndex(
    ({ type, level, content }) => type === 'text' && level === 0 && content.includes(SEPARATOR),
  );
  const token = line[at];
  if (!token) return null;
  const cut = token.content.indexOf(SEPARATOR);
  const question = [...line.slice(0, at), copy(state, token, token.content.slice(0, cut))];
  const answer = [
    copy(state, token, token.content.slice(cut + SEPARATOR.length)),
    ...line.slice(at + 1),
  ];
  return hasContent(question) && hasContent(answer) ? { question, answer } : null;
}

interface Card {
  question: Token[];
  answer: Token[];
  /** Líneas desde el principio del párrafo. */
  offset: number;
}

/** Las tarjetas de un párrafo, o null si no empieza por una. */
function cardsIn(state: StateCore, inline: Token): Card[] | null {
  const lines: Token[][] = [[]];
  const breaks: Token[] = [];
  for (const token of inline.children ?? []) {
    if (token.level === 0 && /^(soft|hard)break$/.test(token.type)) {
      breaks.push(token);
      lines.push([]);
    } else lines.at(-1)?.push(token);
  }
  const cards: Card[] = [];
  for (const [offset, line] of lines.entries()) {
    const parts = splitLine(state, line);
    const last = cards.at(-1);
    const gap = breaks[offset - 1];
    if (parts) cards.push({ ...parts, offset });
    else if (!last) return null;
    // Una línea sin separador sigue la respuesta anterior.
    else if (gap) last.answer.push(gap, ...line);
  }
  return cards;
}

/**
 * Tarjetas de repaso: `Pregunta :: Respuesta`, una por línea. Es una lista de definiciones, que se
 * lee igual de bien impresa o en otra aplicación. `\::` deja los dos puntos como están.
 */
export function cards(md: MarkdownIt): void {
  // Antes de unir los textos: después, unos dos puntos escapados ya no se distinguen.
  md.core.ruler.before('text_join', 'cards', (state) => {
    if (!state.src.includes(SEPARATOR)) return;
    const next: Token[] = [];
    for (let index = 0; index < state.tokens.length; index++) {
      const open = state.tokens[index] as Token;
      const inline = state.tokens[index + 1];
      const isTask = /^\[[ xX]\]\s/.test(inline?.content ?? '');
      const found =
        open.type === 'paragraph_open' && inline && !isTask ? cardsIn(state, inline) : null;
      if (!inline || !found) {
        next.push(open);
        continue;
      }
      index += 2;
      const start = open.map?.[0] ?? 0;
      let { level } = open;
      const add = (type: string, tag: string, nesting: -1 | 0 | 1, line: number | null = null) => {
        const token = new state.Token(type, tag, nesting);
        token.block = true;
        if (nesting < 0) level--;
        token.level = level;
        if (nesting > 0) level++;
        if (line !== null) token.map = [line, line + 1];
        next.push(token);
        return token;
      };
      const side = (tag: string, children: Token[]) => {
        add(`card_${tag}_open`, tag, 1);
        const text = add('inline', '', 0);
        text.content = textOf(children);
        text.children = children;
        add(`card_${tag}_close`, tag, -1);
      };
      add('cards_open', 'dl', 1, start).attrSet('class', 'md-cards');
      for (const { question, answer, offset } of found) {
        const card = add('card_open', 'div', 1, start + offset);
        card.attrSet('class', 'md-card');
        card.meta = { question: textOf(question) };
        side('dt', question);
        side('dd', answer);
        add('card_close', 'div', -1);
      }
      add('cards_close', 'dl', -1);
    }
    state.tokens = next;
  });
}

/** Las preguntas de un grupo de tokens, en su orden. */
export const questionsIn = (tokens: readonly Token[]): string[] =>
  tokens
    .filter(({ type }) => type === 'card_open')
    .map(({ meta }) => (meta as { question: string }).question);
