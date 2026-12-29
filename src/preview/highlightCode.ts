import { LanguageDescription, type LanguageSupport } from '@codemirror/language';
import { classHighlighter, highlightCode } from '@lezer/highlight';

/** Por encima de este tamaño, el bloque se muestra sin colores. */
const MAX_LENGTH = 100_000;
const MAX_CACHED = 200;
/** Milisegundos de resaltado inmediato por fotograma; el resto espera su turno. */
const FRAME_BUDGET = 8;

type Segments = (readonly [text: string, className: string])[];

const cache = new Map<string, Segments>();
let languages: readonly LanguageDescription[] | null = null;
let spent = 0;

function tokenize({ language }: LanguageSupport, code: string): Segments {
  const segments: Segments = [];
  highlightCode(
    code,
    language.parser.parse(code),
    classHighlighter,
    (text, classes) => segments.push([text, classes]),
    () => segments.push(['\n', '']),
  );
  return segments;
}

function paint(element: Element, segments: Segments): void {
  element.replaceChildren(
    ...segments.map(([text, className]) => {
      if (!className) return document.createTextNode(text);
      const span = document.createElement('span');
      span.className = className;
      span.textContent = text;
      return span;
    }),
  );
}

async function supportFor(name: string): Promise<LanguageSupport | null> {
  languages ??= (await import('@codemirror/language-data')).languages;
  const description = LanguageDescription.matchLanguageName(languages, name, false);
  return description?.load() ?? null;
}

/** Sin repartir el trabajo entre fotogramas: para exportar, donde quien llama ya hace pausas. */
export async function highlightNow(element: Element, name: string): Promise<void> {
  const code = element.textContent;
  if (code.length > MAX_LENGTH) return;
  const support = await supportFor(name);
  if (support) paint(element, tokenize(support, code));
}

const loaded = new Map<string, LanguageSupport | null>();

/**
 * Colorea un bloque con la gramática de CodeMirror de su lenguaje, que se descarga la primera vez.
 * Solo crea nodos de texto y `span`: el código nunca se interpreta como HTML.
 */
export async function highlightInto(element: Element, name: string): Promise<void> {
  const code = element.textContent;
  if (code.length > MAX_LENGTH) return;
  const key = `${name}\n${code}`;

  const run = (support: LanguageSupport) => {
    let segments = cache.get(key);
    if (!segments) {
      const start = performance.now();
      segments = tokenize(support, code);
      if (spent === 0) {
        requestAnimationFrame(() => {
          spent = 0;
        });
      }
      spent += performance.now() - start;
    }
    cache.delete(key);
    cache.set(key, segments);
    const oldest = cache.keys().next().value;
    if (cache.size > MAX_CACHED && oldest !== undefined) cache.delete(oldest);
    paint(element, segments);
  };

  // Con el lenguaje ya descargado se pinta en el mismo fotograma: editar código no parpadea.
  const ready = loaded.get(name);
  if (ready && (cache.has(key) || spent < FRAME_BUDGET)) {
    run(ready);
    return;
  }
  if (ready === null) return;
  const support = await supportFor(name);
  loaded.set(name, support);
  if (!support) return;
  while (spent >= FRAME_BUDGET) {
    await new Promise((resolve) => setTimeout(resolve, 16));
    if (!element.isConnected) return;
  }
  run(support);
}
