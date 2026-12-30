import type { Cover } from '../export/cover';

export type Slide = readonly Element[];

/**
 * Reparte los bloques en diapositivas: por los separadores (`---`) si los hay y, si no, por los
 * encabezados 1 y 2. Las notas al pie van juntas en la última.
 */
export function splitSlides(content: Element): Slide[] {
  const blocks = [...content.children];
  const byRule = blocks.some((block) => block.matches('hr'));
  const slides: Element[][] = [[]];
  for (const block of blocks) {
    const starts = byRule ? block.matches('hr') : block.matches('h1, h2');
    if (starts || block.matches('.md-footnotes')) slides.push([]);
    if (!block.matches('hr')) slides.at(-1)?.push(block);
  }
  return slides.filter((slide) =>
    slide.some((block) => block.textContent.trim() !== '' || block.querySelector('img, svg')),
  );
}

/** Quién presenta y cuándo, debajo del título, si está en las propiedades. */
export function signTitle([first]: readonly Slide[], cover: Cover): Slide | null {
  const data = [cover.author, cover.subject, cover.course, cover.date].filter(Boolean);
  if (!cover.author || !first?.some((block) => block.matches('h1'))) return null;
  const line = document.createElement('p');
  line.className = 'slide-signature';
  line.textContent = data.join(' · ');
  return [...first, line];
}
