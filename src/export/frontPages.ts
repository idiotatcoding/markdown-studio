import type { ClassroomDictionary } from '../i18n/classroom';
import type { Cover } from './cover';

export interface PdfOptions {
  /** null: sin portada. */
  cover: Cover | null;
  toc: boolean;
  /** Título arriba y número abajo en cada página. */
  numbers: boolean;
}

function element(tag: string, className: string, ...children: (Node | string)[]): HTMLElement {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

function coverPage(cover: Cover, labels: ClassroomDictionary['coverFields']): HTMLElement {
  const line = (field: 'institution' | 'subtitle', className: string) =>
    cover[field] ? [element('p', className, cover[field])] : [];
  const details = (['author', 'subject', 'course', 'date'] as const).filter((field) => cover[field]);
  return element(
    'section',
    'md-content md-cover',
    ...line('institution', 'md-cover-institution'),
    element('h1', '', cover.title),
    ...line('subtitle', 'md-cover-subtitle'),
    element(
      'dl',
      '',
      ...details.map((field) =>
        element('div', '', element('dt', '', labels[field]), element('dd', '', cover[field])),
      ),
    ),
  );
}

function tocPage(headings: readonly HTMLElement[], title: string): HTMLElement {
  const top = Math.min(...headings.map(({ tagName }) => Number(tagName[1])));
  const items = headings.map((heading) => {
    const link = element('a', '', element('span', '', heading.textContent.trim()));
    link.setAttribute('href', `#${heading.id}`);
    const item = element('li', '', link);
    item.dataset.level = String(Number(heading.tagName[1]) - top + 1);
    return item;
  });
  return element('nav', 'md-content md-toc', element('h2', '', title), element('ul', '', ...items));
}

const same = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Páginas que van delante del documento. Si el título ya está en la portada, no se repite. */
export function frontPages(
  main: HTMLElement,
  { cover, toc }: PdfOptions,
  c: ClassroomDictionary,
): HTMLElement[] {
  const pages: HTMLElement[] = [];
  const first = main.firstElementChild;
  if (cover) {
    pages.push(coverPage(cover, c.coverFields));
    if (first?.matches('h1') && same(first.textContent, cover.title)) first.remove();
  }
  if (toc) {
    const headings = [...main.querySelectorAll<HTMLElement>(':is(h1, h2, h3)[id]')];
    const titles = headings.filter((heading) => heading.matches('h1'));
    // El título del documento, si es el único, no es un apartado.
    const listed = headings.filter(
      (heading) => heading.textContent.trim() !== '' && (titles.length > 1 || heading !== titles[0]),
    );
    if (listed.length > 0) pages.push(tocPage(listed, c.toc));
  }
  return pages;
}
