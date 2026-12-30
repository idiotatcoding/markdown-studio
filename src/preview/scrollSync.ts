import type { EditorView } from '@codemirror/view';
import { lineOf } from './blocks';

interface Anchor {
  line: number;
  top: number;
}

/**
 * Tras mover un panel por código se ignora su scroll durante este tiempo, salvo que se aleje más
 * de `USER_DISTANCE` px: CodeMirror corrige la posición unos píxeles, pero un salto es de la persona.
 */
const SUPPRESSED_FOR = 200;
const USER_DISTANCE = 100;
const SETTLE_AFTER = 150;
/**
 * Los bloques lejanos tienen una altura estimada (`content-visibility`). Al llegar a ellos se calcula
 * la real en los fotogramas siguientes, y hay que volver a alinear.
 */
const ALIGN_FRAMES = 3;

/** Interpola entre las dos anclas que rodean `value`. `anchors` crece en ambos campos. */
export function interpolate(
  anchors: Anchor[],
  value: number,
  from: keyof Anchor,
  to: keyof Anchor,
): number {
  const next = anchors.findIndex((anchor) => anchor[from] > value);
  const end = anchors[next];
  const start = anchors[next - 1];
  if (!start) return next === -1 ? (anchors.at(-1)?.[to] ?? 0) : (anchors[0]?.[to] ?? 0);
  if (!end) return anchors.at(-1)?.[to] ?? 0;
  const ratio = (value - start[from]) / (end[from] - start[from]);
  return start[to] + ratio * (end[to] - start[to]);
}

const isText = (block: Element) => block.firstElementChild?.tagName === 'P';

/** Último índice cuyo valor no supera `target`. `valueAt` debe ser creciente. */
function lastIndexUpTo(length: number, target: number, valueAt: (index: number) => number): number {
  let low = 0;
  let high = length - 1;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (valueAt(middle) <= target) low = middle;
    else high = middle - 1;
  }
  return low;
}

/**
 * Mantiene alineados el editor y la vista previa por número de línea. Solo mide el bloque que está
 * en el borde superior: recorrer un documento largo en cada tecla la haría lenta.
 */
export function syncScroll(view: EditorView, preview: HTMLElement, content: Element): () => void {
  const editor = view.scrollDOM;
  const moved = new Map<Element, { until: number; top: number }>();

  /** Posición de cada panel ya atendida: si ha cambiado mucho, su evento está por llegar. */
  const handled = new Map<Element, number>();
  const jumped = (element: Element) =>
    Math.abs(element.scrollTop - (handled.get(element) ?? element.scrollTop)) >= USER_DISTANCE;

  const move = (target: HTMLElement, top: number) => {
    const before = target.scrollTop;
    target.scrollTop = top;
    handled.set(target, target.scrollTop);
    if (target.scrollTop !== before) {
      moved.set(target, { until: performance.now() + SUPPRESSED_FOR, top: target.scrollTop });
    }
  };
  const suppressed = (element: Element) => {
    const last = moved.get(element);
    return (
      last !== undefined &&
      performance.now() < last.until &&
      Math.abs(element.scrollTop - last.top) < USER_DISTANCE
    );
  };
  const atEnd = (element: HTMLElement) =>
    element.scrollTop > 0 && element.scrollTop + element.clientHeight >= element.scrollHeight - 1;

  // Las notas al pie se muestran al final aunque se definan antes: no sirven de ancla.
  // Repartidos en columnas, los párrafos no van de arriba abajo, y WebKit no sabe dónde está cada
  // uno: entre dos bloques que ocupan todo el ancho se avanza en proporción.
  const blocks = content.matches('[data-design="imprenta"]')
    ? [...content.children].filter((block, index) => index === 0 || !isText(block))
    : content.children;
  const count = blocks.length - (content.querySelector(':scope > :last-child .md-footnotes') ? 1 : 0);
  const lineAt = (index: number) => Number(blocks[index]?.getAttribute('data-line'));
  const topOf = (element: Element | undefined) =>
    element
      ? (element === blocks[0] ? content : element).getBoundingClientRect().top -
        preview.getBoundingClientRect().top +
        preview.scrollTop
      : preview.scrollHeight;

  /** Anclas de un bloque: su inicio, sus elementos interiores y el inicio del siguiente. */
  const anchorsIn = (index: number): Anchor[] => {
    const block = blocks[index];
    const next = blocks[index + 1];
    const end = {
      line: index + 1 < count ? lineAt(index + 1) : view.state.doc.lines,
      top: topOf(next),
    };
    let last = { line: lineAt(index), top: topOf(block) };
    const anchors = [last];
    for (const element of block?.querySelectorAll('[data-line]') ?? []) {
      const line = lineOf(element);
      if (line <= last.line || line >= end.line) continue;
      const top = topOf(element);
      if (top <= last.top) continue;
      last = { line, top };
      anchors.push(last);
    }
    return [...anchors, end];
  };
  // El texto empieza algo por debajo del borde del panel (relleno superior).
  const padding = () => view.documentPadding.top;

  let frame = 0;
  /** Panel que se está alineando: sus cambios de posición no son de la persona. */
  let aligning: HTMLElement | null = null;
  const stopAligning = () => {
    cancelAnimationFrame(frame);
    aligning = null;
    preview.style.overflowAnchor = '';
  };
  const align = (target: HTMLElement, update: () => void) => {
    stopAligning();
    aligning = target;
    // Sin la corrección del navegador, un salto de la vista previa solo puede ser de la persona.
    if (target === preview) preview.style.overflowAnchor = 'none';
    let left = ALIGN_FRAMES;
    const again = () => {
      // La persona acaba de saltar en este panel y su evento está por llegar: no se deshace.
      if (jumped(target)) {
        stopAligning();
        return;
      }
      update();
      if (left-- > 0) frame = requestAnimationFrame(again);
      else stopAligning();
    };
    again();
  };
  /** Un salto de la persona en el panel que se está alineando gana a la alineación. */
  const isCorrection = (element: HTMLElement) => {
    if (aligning !== element) return false;
    if (!jumped(element)) return true;
    stopAligning();
    return false;
  };

  const alignPreview = () => {
    if (editor.scrollTop <= 0) move(preview, 0);
    else if (atEnd(editor)) move(preview, preview.scrollHeight);
    else {
      const block = view.lineBlockAtHeight(editor.scrollTop - padding());
      const { number } = view.state.doc.lineAt(block.from);
      const fraction = (editor.scrollTop - padding() - block.top) / block.height;
      const line = number - 1 + Math.min(1, Math.max(0, fraction));
      const index = lastIndexUpTo(count, line, lineAt);
      move(preview, interpolate(anchorsIn(index), line, 'line', 'top'));
    }
  };

  const alignEditor = () => {
    if (preview.scrollTop <= 0) move(editor, 0);
    else if (atEnd(preview)) move(editor, editor.scrollHeight);
    else {
      const index = lastIndexUpTo(count, preview.scrollTop, (at) => topOf(blocks[at]));
      const line = interpolate(anchorsIn(index), preview.scrollTop, 'top', 'line');
      const number = Math.min(Math.floor(line) + 1, view.state.doc.lines);
      const block = view.lineBlockAt(view.state.doc.line(number).from);
      move(editor, block.top + (line - Math.floor(line)) * block.height + padding());
    }
  };

  // Si los dos se mueven en el mismo fotograma, un salto en uno gana a la corrección del otro.
  const fromEditor = () => {
    const correction = isCorrection(editor);
    handled.set(editor, editor.scrollTop);
    if (count === 0 || correction || suppressed(editor) || jumped(preview)) return;
    align(preview, alignPreview);
  };
  const fromPreview = () => {
    // El evento de una posición ya atendida llega tarde: tras mostrar el resto de un texto largo, por
    // ejemplo. Tomarlo por un salto de la persona alejaría el editor de donde está escribiendo.
    if (preview.scrollTop === handled.get(preview)) return;
    const correction = isCorrection(preview);
    handled.set(preview, preview.scrollTop);
    if (count === 0 || correction || suppressed(preview) || jumped(editor)) return;
    align(editor, alignEditor);
  };

  handled.set(editor, editor.scrollTop);
  handled.set(preview, preview.scrollTop);
  // Al conocer la altura real de un bloque, el navegador mueve la vista previa: la ancla o la recorta
  // al final. No es un salto de la persona, cuyo evento de scroll llega antes en cada fotograma.
  const resize = new ResizeObserver(() => {
    if (preview.scrollTop === handled.get(preview)) return;
    handled.set(preview, preview.scrollTop);
    moved.set(preview, { until: performance.now() + SUPPRESSED_FOR, top: preview.scrollTop });
  });
  resize.observe(content);
  // Al escribir, la vista previa alcanza al editor cuando hay una pausa.
  const settle = setTimeout(() => {
    if (view.hasFocus) fromEditor();
  }, SETTLE_AFTER);
  editor.addEventListener('scroll', fromEditor, { passive: true });
  preview.addEventListener('scroll', fromPreview, { passive: true });
  return () => {
    clearTimeout(settle);
    stopAligning();
    resize.disconnect();
    editor.removeEventListener('scroll', fromEditor);
    preview.removeEventListener('scroll', fromPreview);
  };
}
