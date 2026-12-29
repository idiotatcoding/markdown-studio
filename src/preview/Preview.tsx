import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { DEFAULT_THEME } from '../documents/model';
import { library } from '../documents/library';
import { session } from '../documents/session';
import { useEditor } from '../editor/activeEditor';
import { setTask } from '../editor/tasks';
import { useI18n } from '../i18n';
import { useNavigationI18n } from '../i18n/navigation';
import { createResolver, followLink } from '../navigation/links';
import { WIKI_PREFIX } from '../renderer/wikiLinks';
import { isDark } from '../themes/color';
import '../themes/document.css';
import { customThemes } from '../themes/library';
import { resolveTheme } from '../themes/presets';
import { themeVariables } from '../themes/variables';
import { goToAnchor } from './anchor';
import { lineOf, SCROLLABLE } from './blocks';
import { showBrokenImage } from './brokenImage';
import './preview.css';
import { PreviewBlock } from './PreviewBlock';
import { syncScroll } from './scrollSync';
import { useRenderedBlocks } from './useRenderedBlocks';

/** `content-visibility` deja sin calcular los bloques lejanos: medirlos obligaría a hacerlo. */
const isRendered = (element: Element): boolean =>
  typeof element.checkVisibility !== 'function' ||
  element.checkVisibility({ contentVisibilityAuto: true });

/** Bloques anchos con scroll propio: necesitan foco para desplazarse con el teclado. */
function markScrollable(root: Element, shown = false): void {
  for (const element of root.querySelectorAll<HTMLElement>(SCROLLABLE)) {
    if (!shown && !isRendered(element)) continue;
    if (element.scrollWidth > element.clientWidth) element.tabIndex = 0;
    else element.removeAttribute('tabindex');
  }
}

/** Destino de un enlace interno, sin la almohadilla. */
function hashOf(link: Element): string {
  const hash = (link.getAttribute('href') ?? '').slice(1);
  try {
    return decodeURIComponent(hash);
  } catch {
    return hash; // Un `%` suelto en el HTML del usuario: se usa tal cual.
  }
}

const WIKI = WIKI_PREFIX.slice(1);

/** Distingue los enlaces a documentos que no existen, y no solo por el color. */
function markWikiLinks(root: Element, exists: (target: string) => boolean, title: string): void {
  for (const link of root.querySelectorAll<HTMLElement>(`a[href^="${WIKI_PREFIX}"]`)) {
    const missing = !exists(hashOf(link).slice(WIKI.length));
    link.classList.toggle('md-wikilink-missing', missing);
    if (missing) link.title = title;
    else link.removeAttribute('title');
  }
}

/** Marca cada bloque una sola vez. */
function wikiLinkMarker(exists: (target: string) => boolean, title: string) {
  const seen = new WeakSet<Element>();
  return (blocks: HTMLCollection) => {
    for (const block of blocks) {
      if (seen.has(block)) continue;
      seen.add(block);
      markWikiLinks(block, exists, title);
    }
  };
}

interface Props {
  active: boolean;
  /** Editor y vista previa a la vez: el scroll va sincronizado. */
  split: boolean;
}

export default function Preview({ active, split }: Props) {
  const t = useI18n();
  const n = useNavigationI18n();
  const root = useRef<HTMLDivElement>(null);
  const rendered = useRenderedBlocks(active);
  const source = useRef('');
  const refocusLine = useRef<number | null>(null);
  const { view } = useEditor();
  const custom = customThemes.use();
  const { doc } = session.use();
  const temaId = doc?.temaId ?? DEFAULT_THEME;
  const folder = doc?.carpeta ?? '';
  const { docs } = library.use();
  const resolve = useMemo(() => createResolver(docs), [docs]);
  const theme = useMemo(() => resolveTheme(temaId, custom ?? []), [temaId, custom]);
  const dark = isDark(theme.colors.background);
  // Un tema propio que aún se está leyendo: se espera para no mostrar otro un instante.
  const waiting = custom === null && theme.id !== temaId;

  // En el panel, para que el fondo del tema llegue a los bordes.
  useLayoutEffect(() => {
    const pane = root.current?.closest<HTMLElement>('.pane-preview');
    if (!pane) return;
    const variables = Object.entries(themeVariables(theme));
    for (const [name, value] of variables) pane.style.setProperty(name, value);
    return () => {
      for (const [name] of variables) pane.style.removeProperty(name);
    };
  }, [theme]);

  useLayoutEffect(() => {
    const element = root.current;
    if (!element || !rendered) return;
    source.current = rendered.markdown;
    // Marcar una tarea vuelve a montar su bloque: el foco sigue en la misma casilla.
    if (refocusLine.current === null || document.activeElement !== document.body) return;
    const box = [...element.querySelectorAll<HTMLElement>('.md-task')].find(
      (task) => lineOf(task) === refocusLine.current,
    );
    refocusLine.current = null;
    box?.focus({ preventScroll: true });
  }, [rendered]);

  // Solo en los bloques nuevos, salvo que cambien los documentos: recorrerlos todos sería lento.
  const markNew = useMemo(
    () => wikiLinkMarker((target) => resolve(target, folder) !== null, n.missingLink),
    [resolve, folder, n],
  );
  useLayoutEffect(() => {
    if (root.current && rendered) markNew(root.current.children);
  }, [rendered, markNew]);

  // Obliga a calcular el diseño: se espera a una pausa para no frenar la escritura.
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const markLater = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (root.current) markScrollable(root.current);
    }, 150);
  }, []);
  useEffect(markLater, [rendered, markLater]);

  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element).closest('a[href^="#"]');
      if (!link) return;
      event.preventDefault();
      const hash = hashOf(link);
      if (hash.startsWith(WIKI)) void followLink(hash.slice(WIKI.length));
      else goToAnchor(element, hash);
    };
    const onChange = (event: Event) => {
      const box = event.target;
      if (!(box instanceof HTMLInputElement) || !box.matches('.md-task')) return;
      const line = lineOf(box);
      if (setTask(line, box.checked, source.current)) refocusLine.current = line;
      else box.checked = !box.checked;
    };
    // `error` no burbujea: se escucha en la fase de captura.
    const onError = (event: Event) => {
      if (event.target instanceof HTMLImageElement) showBrokenImage(event.target, t);
    };
    const resize = new ResizeObserver(markLater);
    resize.observe(element);
    // Un bloque lejano se mide al acercarse. El evento burbujea desde cada bloque.
    const onShown = (event: Event) => {
      if ((event as ContentVisibilityAutoStateChangeEvent).skipped) return;
      // En WebKit, `checkVisibility` puede seguir diciendo que no se ve.
      if (event.target instanceof Element) markScrollable(event.target, true);
    };
    element.addEventListener('contentvisibilityautostatechange', onShown);
    element.addEventListener('click', onClick);
    element.addEventListener('change', onChange);
    element.addEventListener('error', onError, true);
    return () => {
      resize.disconnect();
      element.removeEventListener('contentvisibilityautostatechange', onShown);
      element.removeEventListener('click', onClick);
      element.removeEventListener('change', onChange);
      element.removeEventListener('error', onError, true);
    };
  }, [t, markLater]);

  useEffect(() => {
    const content = root.current;
    const scroller = content?.closest<HTMLElement>('.pane-preview');
    if (!split || !view || !content || !scroller) return;
    return syncScroll(view, scroller, content);
    // Con cada render cambian las líneas de los bloques y hay que volver a medir.
  }, [split, view, rendered]);

  const empty = rendered?.blocks.length === 0;
  return (
    <>
      {empty && <p className="preview-empty">{t.previewEmpty}</p>}
      <div ref={root} className="md-content" style={waiting ? { visibility: 'hidden' } : undefined}>
        {rendered?.blocks.map(({ key, unsafeHtml, line }) => (
          <PreviewBlock key={key} unsafeHtml={unsafeHtml} line={line} dark={dark} />
        ))}
      </div>
    </>
  );
}
