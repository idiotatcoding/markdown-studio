/** Algunos temas pintan una tira detrás de cada línea del título: hace falta un elemento en línea. */
export function wrapTitles(root: ParentNode): void {
  for (const title of root.querySelectorAll('h1')) {
    const span = document.createElement('span');
    span.className = 'md-title';
    span.append(...title.childNodes);
    title.append(span);
  }
}
