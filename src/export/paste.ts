import { toBase64 } from '../storage/base64';

/** Los editores de correo y Word descartan las hojas de estilo: solo respetan lo que va en cada elemento. */
const STYLES: readonly (readonly [selector: string, style: Partial<CSSStyleDeclaration>])[] = [
  ['table', { borderCollapse: 'collapse' }],
  ['th, td', { border: '1px solid #999999', padding: '4px 8px' }],
  ['pre', { padding: '8px 12px', background: '#f3f3f3', color: '#111111', whiteSpace: 'pre-wrap' }],
  ['pre, code, kbd, samp', { fontFamily: 'Consolas, Menlo, monospace' }],
  ['blockquote, .md-callout', { margin: '0 0 0 8px', paddingLeft: '12px', borderLeft: '3px solid #999999' }],
  ['.md-callout-title, .md-card dt', { fontWeight: 'bold' }],
  ['.md-align-left', { textAlign: 'left' }],
  ['.md-align-center', { textAlign: 'center' }],
  ['.md-align-right', { textAlign: 'right' }],
];

/** Atributos que solo entienden la aplicación o el archivo exportado. */
const OWN = ['class', 'id', 'data-line', 'rel', 'target', 'referrerpolicy'];

/**
 * El documento como lo entiende quien lo recibe al pegar: sin clases, sin enlaces a secciones y con
 * las fórmulas en su código, porque casi ningún editor acepta MathML.
 */
export async function forPaste(
  root: DocumentFragment,
  drawDiagram: (source: string) => Promise<HTMLImageElement | null>,
): Promise<DocumentFragment> {
  for (const back of root.querySelectorAll('.md-footnote-back')) back.remove();
  for (const link of root.querySelectorAll('a[href^="#"]')) link.replaceWith(...link.childNodes);
  for (const box of root.querySelectorAll('input')) box.replaceWith(box.checked ? '[x]' : '[ ]');
  for (const formula of root.querySelectorAll('.md-math')) {
    const mark = formula.classList.contains('md-math-display') ? '$$' : '$';
    formula.replaceWith(`${mark}${formula.textContent.trim()}${mark}`);
  }
  for (const code of root.querySelectorAll('pre > code.language-mermaid')) {
    const image = await drawDiagram(code.textContent);
    if (image) code.parentElement?.replaceWith(image);
  }
  for (const details of root.querySelectorAll('details')) details.open = true;
  for (const [selector, style] of STYLES) {
    for (const node of root.querySelectorAll<HTMLElement>(selector)) Object.assign(node.style, style);
  }
  for (const node of root.querySelectorAll('*')) for (const name of OWN) node.removeAttribute(name);
  return root;
}

/** Al doble de tamaño, para que se lea bien ampliada o impresa. */
const SCALE = 2;

/** Los correos no admiten SVG. Devuelve null si el navegador no puede dibujarlo. */
export async function toPng(
  svg: SVGSVGElement,
  { background, alt }: { background: string; alt: string },
): Promise<HTMLImageElement | null> {
  const { width, height } = svg.viewBox.baseVal;
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context || !width || !height) return null;
  canvas.width = width * SCALE;
  canvas.height = height * SCALE;
  svg.setAttribute('width', String(width));
  svg.setAttribute('height', String(height));
  const source = new Image();
  const text = new XMLSerializer().serializeToString(svg);
  source.src = `data:image/svg+xml;base64,${await toBase64(new Blob([text]))}`;
  await source.decode();
  context.fillStyle = background;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  const image = document.createElement('img');
  image.src = canvas.toDataURL('image/png');
  image.alt = alt;
  image.width = Math.round(width);
  image.height = Math.round(height);
  return image;
}
