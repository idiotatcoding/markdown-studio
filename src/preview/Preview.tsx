import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { DEFAULT_THEME } from '../documents/model';
import { session } from '../documents/session';
import { useEditor } from '../editor/activeEditor';
import { setTask } from '../editor/tasks';
import { useI18n } from '../i18n';
import { ID_PREFIX } from '../renderer/sanitize';
import { isDark } from '../themes/color';
import '../themes/document.css';
import { customThemes } from '../themes/library';
import { resolveTheme } from '../themes/presets';
import { themeVariables } from '../themes/variables';
import { lineOf } from './blocks';
import { showBrokenImage } from './brokenImage';
import './preview.css';
import { PreviewBlock } from './PreviewBlock';
import { syncScroll } from './scrollSync';
import { useRenderedBlocks } from './useRenderedBlocks';

const SCROLLABLE = '.md-code pre, .md-table, .md-math-display';

/** `content-visibility` deja sin calcular los bloques lejanos: medirlos obligaría a hacerlo. */
const isRendered = (element: Element): boolean =>
  typeof element.checkVisibility !== 'function' ||
  element.checkVisibility({ contentVisibilityAuto: true });

/** Bloques anchos con scroll propio: necesitan foco para desplazarse con el teclado. */
function markScrollable(root: Element): void {
  for (const element of root.querySelectorAll<HTMLElement>(SCROLLABLE)) {
    if (!isRendered(element)) continue;
    if (element.scrollWidth > element.clientWidth) element.tabIndex = 0;
    else element.removeAttribute('tabindex');
  }
}

/** Lleva a un encabezado o a una nota sin cambiar la URL de la aplicación. */
function goToAnchor(root: Element, link: Element): void {
  let id = (link.getAttribute('href') ?? '').slice(1);
  try {
    id = decodeURIComponent(id);
  } catch {
    // Un `%` suelto en el HTML del usuario: se busca tal cual.
  }
  const target = root.querySelector<HTMLElement>(`#${CSS.escape(ID_PREFIX + id)}`);
  if (!target) return;
  target.scrollIntoView({ block: 'start' });
  if (!target.matches('a, input, button')) target.tabIndex = -1;
  target.focus({ preventScroll: true });
}

interface Props {
  active: boolean;
  /** Editor y vista previa a la vez: el scroll va sincronizado. */
  split: boolean;
}

export default function Preview({ active, split }: Props) {
  const t = useI18n();
  const root = useRef<HTMLDivElement>(null);
  const rendered = useRenderedBlocks(active);
  const source = useRef('');
  const refocusLine = useRef<number | null>(null);
  const { view } = useEditor();
  const custom = customThemes.use();
  const temaId = session.use().doc?.temaId ?? DEFAULT_THEME;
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

  // Obliga a calcular el diseño: se espera a una pausa para no frenar la escritura.
  useEffect(() => {
    const timer = setTimeout(() => {
      if (root.current) markScrollable(root.current);
    }, 150);
    return () => {
      clearTimeout(timer);
    };
  }, [rendered]);

  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element).closest('a[href^="#"]');
      if (!link) return;
      event.preventDefault();
      goToAnchor(element, link);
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
    const resize = new ResizeObserver(() => {
      markScrollable(element);
    });
    resize.observe(element);
    // Un bloque lejano se mide al acercarse. El evento burbujea desde cada bloque.
    const onShown = (event: Event) => {
      if (event.target instanceof Element) markScrollable(event.target);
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
  }, [t]);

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
