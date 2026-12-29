import { memo, type ReactNode, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { dictionaries } from '../i18n';
import { ID_PREFIX } from '../renderer/sanitize';
import { SafeHtml } from '../renderer/SafeHtml';
import { getPreferences } from '../state/preferences';
import { assetUrl, onAssetsAdded } from '../storage/assets';
import type { DiagramColors } from '../themes/variables';
import { showBrokenImage } from './brokenImage';
import { highlightInto } from './highlightCode';
import { wrapTitles } from './title';
import { CopyAnchor, CopyCode, Diagram, Formula } from './widgets';

/** Hueco del HTML saneado donde React dibuja un control o un contenido generado. */
interface Slot {
  host: Element;
  render: (context: { line: number; colors: DiagramColors }) => ReactNode;
}

function host(tag: string, className: string): HTMLElement {
  const element = document.createElement(tag);
  element.className = className;
  return element;
}

/** Huecos de las imágenes que no están en el dispositivo, por si llegan al sincronizar. */
const absent = new WeakMap<Element, HTMLImageElement>();

onAssetsAdded((ids) => {
  for (const fallback of document.querySelectorAll<HTMLElement>('.md-image-broken')) {
    const image = absent.get(fallback);
    if (!image || !ids.includes(image.dataset.asset ?? '')) continue;
    fallback.replaceWith(image);
    prepareImage(image);
  }
});

function prepareImage(image: HTMLImageElement): void {
  const t = dictionaries[getPreferences().locale];
  const id = image.dataset.asset;
  if (!id) {
    if (!image.getAttribute('src')) showBrokenImage(image, t);
    return;
  }
  assetUrl(id).then(
    (url) => {
      if (url) image.src = url;
      else absent.set(showBrokenImage(image, t), image);
    },
    () => {
      showBrokenImage(image, t);
    },
  );
}

/** Prepara el HTML recién insertado y devuelve los huecos para React. */
function prepare(root: Element): Slot[] {
  const slots: Slot[] = [];

  for (const code of root.querySelectorAll('pre > code')) {
    const pre = code.parentElement as HTMLElement;
    const language = /language-(\S+)/.exec(code.className)?.[1];
    const source = code.textContent;
    const frame = host('div', language === 'mermaid' ? 'md-diagram-frame' : 'md-code');
    const line = pre.getAttribute('data-line') ?? '0';
    frame.setAttribute('data-line', line);
    pre.removeAttribute('data-line');
    pre.replaceWith(frame);
    if (language === 'mermaid') {
      slots.push({
        host: frame,
        render: (context) => (
          <Diagram source={source} line={context.line + Number(line)} colors={context.colors} />
        ),
      });
      continue;
    }
    const button = host('div', 'md-code-actions');
    frame.append(button, pre);
    slots.push({ host: button, render: () => <CopyCode code={source.replace(/\n$/, '')} /> });
    // Sin conexión, el código se queda sin colores.
    if (language) highlightInto(code, language).catch(() => undefined);
  }

  for (const element of root.querySelectorAll('.md-math')) {
    const tex = element.textContent;
    const display = element.classList.contains('md-math-display');
    element.textContent = '';
    slots.push({ host: element, render: () => <Formula tex={tex} display={display} /> });
  }

  for (const heading of root.querySelectorAll('h2[id]')) {
    const slug = heading.id.slice(ID_PREFIX.length);
    const text = heading.textContent.trim();
    // El botón va al lado, no dentro: el nombre del encabezado no cambia.
    const row = host('div', 'md-heading');
    const button = host('span', 'md-heading-actions');
    heading.replaceWith(row);
    row.append(heading, button);
    slots.push({ host: button, render: () => <CopyAnchor slug={slug} heading={text} /> });
  }

  wrapTitles(root);
  root.querySelectorAll('img').forEach(prepareImage);
  return slots;
}

interface Props {
  unsafeHtml: string;
  line: number;
  colors: DiagramColors;
}

/** Bloque de la vista previa. Su HTML no cambia nunca: si cambia el texto, se monta otro. */
export const PreviewBlock = memo(function PreviewBlock({ unsafeHtml, line, colors }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const prepared = useRef(false);
  const [slots, setSlots] = useState<Slot[]>([]);

  useLayoutEffect(() => {
    if (prepared.current || !root.current) return;
    prepared.current = true;
    const found = prepare(root.current);
    if (found.length > 0) setSlots(found);
  }, []);

  return (
    <>
      <SafeHtml
        ref={root}
        className="md-block"
        data-line={line}
        profile="user"
        unsafeHtml={unsafeHtml}
      />
      {slots.map((slot, index) => createPortal(slot.render({ line, colors }), slot.host, index))}
    </>
  );
});
