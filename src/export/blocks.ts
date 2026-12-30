import { type Dictionary, dictionaries } from '../i18n';
import { SCROLLABLE } from '../preview/blocks';
import { showBrokenImage } from '../preview/brokenImage';
import { renderDiagram, renderFormula } from '../preview/generated';
import { highlightNow } from '../preview/highlightCode';
import { wrapTitles } from '../preview/title';
import { RenderClient } from '../renderer/renderClient';
import { ID_PREFIX, nodeSanitizers, type SafeProfile } from '../renderer/sanitize';
import { assetUrl, getAsset } from '../storage/assets';
import { toBase64 } from '../storage/base64';
import { diagramColors } from '../themes/variables';
import { forPaste, toPng } from './paste';
import type { DocumentTheme, Locale, RenderedBlock } from '../types';

export type ExportStep = 'render' | 'blocks' | 'images';

export interface ExportJob {
  markdown: string;
  locale: Locale;
  theme: DocumentTheme;
  /**
   * `print`: el contenido se imprime desde la propia página, junto a la vista previa.
   * `paste`: para pegarlo en otra aplicación.
   */
  target: 'html' | 'print' | 'paste';
  /** Con `print`: se va a leer en la pantalla, y un lector de pantalla necesita las fórmulas. */
  screen?: boolean;
  /** Solo los bloques con tarjetas: los demás no se dibujan ni descargan sus imágenes. */
  cardsOnly?: boolean;
  signal: AbortSignal;
  onProgress: (step: ExportStep, done: number, total: number) => void;
}

export interface ExportedContent {
  /** Saneado: se puede insertar en la página o escribir en un archivo. */
  main: HTMLElement;
  /** Las preguntas de las tarjetas, en el mismo orden que en `main`. */
  questions: string[];
  remoteImages: number;
  missingImages: number;
}

const IMAGE_TIMEOUT = 15_000;
/** Milisegundos de trabajo seguido antes de dejar que la página responda. */
const SLICE = 30;

/** Rechaza en cuanto se cancela, sin esperar a que termine `work`. */
function abortable<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const abort = () => {
      reject(signal.reason as Error);
    };
    if (signal.aborted) abort();
    signal.addEventListener('abort', abort, { once: true });
    work.then(resolve, reject).finally(() => {
      signal.removeEventListener('abort', abort);
    });
  });
}

function render(markdown: string, t: Dictionary, signal: AbortSignal): Promise<RenderedBlock[]> {
  let client: RenderClient | undefined;
  const blocks = new Promise<RenderedBlock[]>((resolve, reject) => {
    client = new RenderClient(resolve, () => {
      reject(new Error('El renderizador no ha respondido'));
    });
    const { callouts, footnotes, footnoteBack } = t;
    client.render({ markdown, labels: { callouts, footnotes, footnoteBack } });
  });
  return abortable(blocks, signal).finally(() => client?.dispose());
}

function element(tag: string, className: string, ...children: Node[]): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  node.append(...children);
  return node;
}

/** Los enlaces internos y sus destinos comparten prefijo: en un archivo aparte no hace falta. */
function linkAnchors(root: DocumentFragment, prefix: string): void {
  for (const target of root.querySelectorAll(`[id^="${ID_PREFIX}"]`)) {
    target.id = prefix + target.id.slice(ID_PREFIX.length);
  }
  for (const link of root.querySelectorAll('a[href^="#"]')) {
    link.setAttribute('href', `#${prefix}${(link.getAttribute('href') ?? '').slice(1)}`);
  }
}

async function generated(
  profile: SafeProfile,
  html: Promise<string>,
): Promise<DocumentFragment | null> {
  try {
    return nodeSanitizers[profile](await html);
  } catch {
    return null; // Con un error de sintaxis o sin conexión se deja el código.
  }
}

let diagramCount = 0;

const diagram = (source: string, theme: DocumentTheme): Promise<DocumentFragment | null> =>
  generated('diagram', renderDiagram(`exportado-${++diagramCount}`, source, diagramColors(theme)));

async function diagramImage(source: string, theme: DocumentTheme, alt: string) {
  const svg = (await diagram(source, theme))?.querySelector('svg');
  if (!svg) return null;
  return toPng(svg, { background: theme.colors.background, alt }).catch(() => null);
}

/** Bloque saneado, con el código, las fórmulas y los diagramas ya dibujados. */
async function prepare(html: string, { theme, target, screen }: ExportJob, t: Dictionary) {
  const root = nodeSanitizers.user(html);
  const print = target === 'print';
  // Fuera de la aplicación no hay a dónde ir.
  for (const link of root.querySelectorAll('a.md-wikilink')) link.replaceWith(link.textContent);
  if (target === 'paste') return forPaste(root, (source) => diagramImage(source, theme, t.diagram));
  linkAnchors(root, print ? 'print-' : '');
  const math = print ? (screen ? 'htmlAndMathml' : 'html') : 'mathml';

  for (const code of root.querySelectorAll('pre > code')) {
    const pre = code.parentElement as HTMLElement;
    const language = /language-(\S+)/.exec(code.className)?.[1];
    if (language === 'mermaid') {
      const svg = await diagram(code.textContent, theme);
      if (svg) {
        const frame = element('div', 'md-diagram md-diagram-frame', svg);
        frame.setAttribute('role', 'img');
        frame.setAttribute('aria-label', t.diagram);
        pre.replaceWith(frame);
        continue;
      }
    } else if (language) await highlightNow(code, language).catch(() => undefined);
    const frame = element('div', 'md-code');
    pre.replaceWith(frame);
    frame.append(pre);
  }

  for (const formula of root.querySelectorAll('.md-math')) {
    const tex = formula.textContent;
    const display = formula.classList.contains('md-math-display');
    const output = await generated('math', renderFormula(tex, display, math));
    if (output) formula.replaceChildren(output);
  }

  wrapTitles(root);
  for (const box of root.querySelectorAll('input')) box.setAttribute('disabled', '');
  // En papel no se pueden abrir.
  if (print) for (const details of root.querySelectorAll('details')) details.open = true;
  // Safari solo desplaza con el teclado lo que recibe el foco, y el archivo no tiene scripts para medir.
  else for (const block of root.querySelectorAll(SCROLLABLE)) block.setAttribute('tabindex', '0');
  for (const node of root.querySelectorAll('[data-line]')) node.removeAttribute('data-line');
  return root;
}

async function embedded(id: string): Promise<string | null> {
  const asset = await getAsset(id);
  return asset ? `data:${asset.mimeType};base64,${await toBase64(asset.data)}` : null;
}

/** ¿Se ve la imagen? Una que no responde no puede dejar la impresión esperando. */
async function isLoaded(image: HTMLImageElement): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<false>((resolve) => {
    timer = setTimeout(() => {
      resolve(false);
    }, IMAGE_TIMEOUT);
  });
  const loaded = image.decode().then(
    () => true,
    () => false,
  );
  return Promise.race([loaded, timeout]).finally(() => {
    clearTimeout(timer);
  });
}

async function addImages(
  main: HTMLElement,
  { target, signal, onProgress }: ExportJob,
  t: Dictionary,
): Promise<Pick<ExportedContent, 'remoteImages' | 'missingImages'>> {
  const images = [...main.querySelectorAll('img')];
  const urls = new Map<string, Promise<string | null>>();
  let done = 0;
  let remoteImages = 0;
  let missingImages = 0;
  const add = async (image: HTMLImageElement) => {
    const id = image.dataset.asset;
    if (id) {
      const url = urls.get(id) ?? (target === 'print' ? assetUrl(id) : embedded(id));
      urls.set(id, url);
      const src = await url.catch(() => null);
      delete image.dataset.asset;
      if (src) image.src = src;
    }
    const src = image.getAttribute('src');
    if (!src || (target === 'print' && !(await isLoaded(image)))) {
      missingImages++;
      showBrokenImage(image, t);
    } else if (/^https?:/i.test(src)) remoteImages++;
    onProgress('images', ++done, images.length);
  };
  if (images.length > 0) onProgress('images', 0, images.length);
  await abortable(Promise.all(images.map(add)), signal);
  return { remoteImages, missingImages };
}

/** Convierte el documento en HTML semántico, saneado y sin nada que dependa de la aplicación. */
export async function buildContent(job: ExportJob): Promise<ExportedContent> {
  const { markdown, locale, signal, onProgress } = job;
  const t = dictionaries[locale];
  onProgress('render', 0, 1);
  const all = await render(markdown, t, signal);
  const blocks = job.cardsOnly ? all.filter(({ questions }) => questions) : all;
  const main = element('main', 'md-content');
  if (job.theme.design) main.dataset.design = job.theme.design;
  let resumed = performance.now();
  for (const [index, { unsafeHtml }] of blocks.entries()) {
    if (index === 0 || performance.now() - resumed > SLICE) {
      onProgress('blocks', index, blocks.length);
      await new Promise((resolve) => setTimeout(resolve));
      resumed = performance.now();
    }
    main.append(await abortable(prepare(unsafeHtml, job, t), signal));
  }
  const questions = blocks.flatMap((block) => block.questions ?? []);
  return { main, questions, ...(await addImages(main, job, t)) };
}
