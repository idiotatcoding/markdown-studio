/** Donde ya hay algo que se pulsa, o un título: sin ellos no se sabe de qué va cada parte. */
const OUTSIDE = 'h1, h2, h3, h4, h5, h6, a, button, summary, .cover-word';
const PRESSABLE = 'a, button, input, summary, audio, video';

/** Convierte cada texto en negrita en algo que se puede tapar. Devuelve los textos, en orden. */
export function findWords(root: Element): HTMLElement[] {
  const words: HTMLElement[] = [];
  for (const bold of root.querySelectorAll('strong, b')) {
    if (bold.closest(OUTSIDE) || bold.querySelector(PRESSABLE)) continue;
    if (!bold.textContent.trim() && !bold.querySelector('img, svg')) continue;
    // No es un <button>: el texto tiene que poder partirse entre dos líneas.
    const word = document.createElement('span');
    const text = document.createElement('span');
    word.className = 'cover-word';
    word.setAttribute('role', 'button');
    word.tabIndex = 0;
    text.className = 'cover-text';
    text.append(...bold.childNodes);
    word.append(text);
    bold.append(word);
    words.push(word);
  }
  return words;
}

/** Lo que dice un texto. Las fórmulas, como se escriben: sin formato, `x^2` se quedaría en `x2`. */
export function spoken(word: Element): string {
  const copy = word.cloneNode(true) as Element;
  for (const formula of copy.querySelectorAll('.katex')) {
    formula.replaceWith(formula.querySelector('annotation')?.textContent ?? '');
  }
  for (const image of copy.querySelectorAll('img')) image.replaceWith(image.alt);
  return copy.textContent.trim();
}

/** El primer texto tapado después de `last`. Al llegar al final sigue por el principio. */
export function nextCovered(covered: ReadonlySet<number>, last: number): number | undefined {
  const order = [...covered].sort((a, b) => a - b);
  return order.find((index) => index > last) ?? order[0];
}
