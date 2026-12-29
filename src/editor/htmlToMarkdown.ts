import TurndownService from 'turndown';
import { sanitizers } from '../renderer/sanitize';

const turndown = new TurndownService({
  headingStyle: 'atx',
  hr: '---',
  bulletListMarker: '-',
  codeBlockStyle: 'fenced',
  emDelimiter: '*',
});

const cellText = (cell: Element) =>
  turndown.turndown(cell.innerHTML).replace(/\s*\n\s*/g, ' ').replace(/\|/g, '\\|').trim();

turndown
  .addRule('strikethrough', {
    filter: ['del', 's'],
    replacement: (content) => (content.trim() ? `~~${content}~~` : content),
  })
  .addRule('listItem', {
    filter: 'li',
    replacement: (content, node, options) => {
      const parent = node.parentElement;
      const siblings = [...(parent?.children ?? [])];
      const start = Number(parent?.getAttribute('start') ?? 1);
      const marker =
        parent?.nodeName === 'OL'
          ? `${start + siblings.indexOf(node)}.`
          : (options.bulletListMarker ?? '-');
      const box = (node as Element).querySelector(':scope > input, :scope > p > input, :scope > label > input');
      const task = box ? (box.hasAttribute('checked') ? '[x] ' : '[ ] ') : '';
      const indent = ' '.repeat(marker.length + 1);
      const text = content.trim().replace(/\n(?=[^\n])/g, `\n${indent}`);
      return `${marker} ${task}${text}${node.nextSibling ? '\n' : ''}`;
    },
  })
  .addRule('table', {
    filter: 'table',
    replacement: (_content, node) => {
      const rows = [...(node as HTMLTableElement).rows].map((row) => [...row.cells].map(cellText));
      const [head] = rows;
      if (!head) return '';
      const width = Math.max(...rows.map((row) => row.length));
      const line = (cells: string[]) =>
        `| ${Array.from({ length: width }, (_, index) => cells[index] ?? '').join(' | ')} |`;
      const lines = [line(head), line(Array<string>(width).fill('---')), ...rows.slice(1).map(line)];
      return `\n\n${lines.join('\n')}\n\n`;
    },
  });

/** Google Docs marca el formato con `style`, que el saneado elimina. Se pasa antes a etiquetas. */
function stylesToTags(root: ParentNode): void {
  for (const element of root.querySelectorAll<HTMLElement>('b, strong')) {
    if (element.style.fontWeight === 'normal') element.replaceWith(...element.childNodes);
  }
  for (const span of root.querySelectorAll<HTMLElement>('span')) {
    const { fontWeight, fontStyle } = span.style;
    const tags = [
      ...(fontWeight === 'bold' || Number(fontWeight) >= 600 ? ['strong'] : []),
      ...(fontStyle === 'italic' ? ['em'] : []),
    ];
    if (span.closest('strong, b, em, i, h1, h2, h3, h4, h5, h6')) continue;
    for (const tag of tags) {
      const wrapper = document.createElement(tag);
      wrapper.append(...span.childNodes);
      span.append(wrapper);
    }
  }
}

/** Convierte HTML del portapapeles en Markdown. Lo sanea con el perfil del contenido del usuario. */
export function htmlToMarkdown(html: string): string {
  // Un documento de DOMParser es inerte: no ejecuta scripts ni descarga imágenes.
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  stylesToTags(parsed.body);
  return turndown.turndown(sanitizers.user(parsed.body.innerHTML)).trim();
}
