import { ChevronLeft, ChevronRight, Maximize, X } from 'lucide-react';
import {
  type CSSProperties,
  type PointerEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { buildContent } from '../export/blocks';
import { readCover } from '../export/cover';
import { useI18n } from '../i18n';
import { useClassroomI18n } from '../i18n/classroom';
import { closeDialog } from '../state/dialog';
import { getDraftText } from '../state/draft';
import { usePreferences } from '../state/preferences';
import '../themes/install';
import { useDocumentTheme } from '../themes/useDocumentTheme';
import { themeStyle } from '../themes/variables';
import { IconButton } from '../ui/IconButton';
import { ICON } from '../ui/icon';
import './present.css';
import { signTitle, type Slide, splitSlides } from './slides';

/** Ancho de la diapositiva antes de ampliarla: el texto ocupa lo mismo en cualquier pantalla. */
const WIDTH = 720;
const NARROW_WIDTH = 440;
/** Si no cabe, el texto se encoge por pasos. Con el último, se desplaza. */
const FITS = [1, 0.9, 0.8, 0.7, 0.6, 0.5];
const SWIPE = 50;
const IDLE = 2500;

const STEPS: Partial<Record<string, number>> = {
  ArrowRight: 1,
  ArrowDown: 1,
  PageDown: 1,
  ' ': 1,
  Enter: 1,
  ArrowLeft: -1,
  ArrowUp: -1,
  PageUp: -1,
  Backspace: -1,
  Home: -Infinity,
  End: Infinity,
};

/** Dibuja la diapositiva a escala, la mayor con la que cabe. */
function fit(stage: HTMLElement, frame: HTMLElement): void {
  const { clientWidth, clientHeight } = stage;
  if (clientWidth === 0) return;
  const zoom = clientWidth / (clientWidth > clientHeight ? WIDTH : NARROW_WIDTH);
  for (const step of FITS) {
    const scale = zoom * step;
    frame.style.width = `${clientWidth / scale}px`;
    frame.style.height = `${clientHeight / scale}px`;
    frame.style.setProperty('--slide-height', `${clientHeight / scale}px`);
    frame.style.transform = `scale(${scale})`;
    if (frame.scrollHeight <= frame.clientHeight && frame.scrollWidth <= frame.clientWidth) return;
  }
}

/** La pantalla no se apaga mientras se habla. */
function useAwake(): void {
  useEffect(() => {
    const { wakeLock } = navigator as { wakeLock?: WakeLock };
    let lock: WakeLockSentinel | undefined;
    let closed = false;
    const request = () => {
      if (document.visibilityState !== 'visible') return;
      wakeLock?.request('screen').then(
        (sentinel) => {
          if (closed) void sentinel.release();
          else lock = sentinel;
        },
        () => undefined, // Con poca batería, el navegador lo niega.
      );
    };
    request();
    document.addEventListener('visibilitychange', request);
    return () => {
      closed = true;
      document.removeEventListener('visibilitychange', request);
      void lock?.release();
    };
  }, []);
}

/** Pasa a pantalla completa y avisa si se sale de ella con Escape. */
function useFullscreen(element: () => HTMLElement | null, onLeave: () => void) {
  const toggled = useRef(false);
  useEffect(() => {
    let entered = false;
    const onChange = () => {
      const active = document.fullscreenElement !== null;
      if (entered && !active && !toggled.current) onLeave();
      entered = active;
      toggled.current = false;
    };
    document.addEventListener('fullscreenchange', onChange);
    // En el móvil ya ocupa la pantalla, y así se sigue pudiendo volver con el gesto del sistema.
    if (document.fullscreenEnabled && matchMedia('(pointer: fine)').matches) {
      element()?.requestFullscreen().catch(() => undefined);
    }
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    };
    // Solo al abrir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return () => {
    if (!document.fullscreenEnabled) return;
    toggled.current = true;
    const change = document.fullscreenElement
      ? document.exitFullscreen()
      : element()?.requestFullscreen();
    change?.catch(() => {
      toggled.current = false;
    });
  };
}

/** Primero se deja la pantalla completa: si desaparece lo que la ocupa, Firefox lo anota como un fallo. */
function close(): void {
  if (document.fullscreenElement) document.exitFullscreen().then(closeDialog, closeDialog);
  else closeDialog();
}

export default function Presentation() {
  const t = useI18n();
  const c = useClassroomI18n();
  const { locale } = usePreferences();
  const { theme } = useDocumentTheme();
  const dialog = useRef<HTMLDialogElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const pressed = useRef<{ x: number; y: number } | null>(null);
  const [slides, setSlides] = useState<readonly Slide[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [index, setIndex] = useState(0);
  const [idle, setIdle] = useState(false);
  const toggleFullscreen = useFullscreen(() => stage.current, closeDialog);
  useAwake();

  useLayoutEffect(() => {
    const element = dialog.current;
    const opener = document.activeElement;
    element?.showModal();
    stage.current?.focus();
    return () => {
      element?.close();
      const lost = document.activeElement === document.body;
      if (lost && opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);

  // Con el texto y el tema de cuando se abre: mientras tanto no se puede escribir.
  useEffect(() => {
    const controller = new AbortController();
    const markdown = getDraftText();
    buildContent({
      markdown,
      locale,
      theme,
      target: 'print',
      signal: controller.signal,
      onProgress: () => undefined,
    }).then(
      ({ main }) => {
        const found = splitSlides(main);
        const signed = signTitle(found, readCover(markdown, locale));
        setSlides(signed ? [signed, ...found.slice(1)] : found);
      },
      () => {
        if (!controller.signal.aborted) setFailed(true);
      },
    );
    return () => {
      controller.abort();
    };
  }, [locale, theme]);

  const total = slides?.length ?? 0;
  const go = useCallback(
    (step: number) => {
      setIndex((previous) => Math.max(0, Math.min(total - 1, previous + step)));
    },
    [total],
  );

  useLayoutEffect(() => {
    const [area, box, target] = [stage.current, frame.current, content.current];
    const slide = slides?.[index];
    if (!area || !box || !target || !slide) return;
    target.replaceChildren(...slide);
    const refit = () => {
      fit(area, box);
    };
    refit();
    box.scrollTop = 0;
    const observer = new ResizeObserver(refit);
    observer.observe(area);
    let current = true;
    void document.fonts.ready.then(() => {
      if (current) refit();
    });
    return () => {
      current = false;
      observer.disconnect();
    };
  }, [slides, index]);

  // Los controles se apartan si no se mueve el puntero.
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const rest = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setIdle(true);
    }, IDLE);
  }, []);
  useEffect(() => {
    rest();
    return () => {
      clearTimeout(timer.current);
    };
  }, [rest]);

  /** Un enlace del propio documento lleva a la diapositiva donde está su destino. */
  const follow = (link: Element): void => {
    // Un `%` suelto en el HTML de la persona no se puede decodificar.
    const hash = (link.getAttribute('href') ?? '').slice(1);
    const id = /%(?![\da-f]{2})/i.test(hash) ? hash : decodeURIComponent(hash);
    const target = slides?.findIndex((slide) =>
      slide.some((block) => block.id === id || block.querySelector(`[id="${CSS.escape(id)}"]`)),
    );
    if (target !== undefined && target !== -1) setIndex(target);
  };

  const onPointerUp = (event: PointerEvent) => {
    const start = pressed.current;
    pressed.current = null;
    if (!start || event.button !== 0) return;
    const [dx, dy] = [event.clientX - start.x, event.clientY - start.y];
    if (Math.abs(dx) > SWIPE && Math.abs(dx) > 2 * Math.abs(dy) && event.pointerType !== 'mouse') {
      go(dx < 0 ? 1 : -1);
      return;
    }
    const interactive = (event.target as Element).closest('a, button, summary, video, audio');
    if (interactive || Math.hypot(dx, dy) > 10) return;
    go(event.clientX < innerWidth / 4 ? -1 : 1);
  };

  let message = '';
  if (failed) message = c.presentationFailed;
  else if (!slides) message = `${c.preparing}...`;
  else if (total === 0) message = c.emptyPresentation;
  return (
    <dialog
      ref={dialog}
      className="present"
      aria-label={t.present}
      style={themeStyle(theme)}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onKeyDown={(event) => {
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        if (event.key.toLowerCase() === 'f') toggleFullscreen();
        const step = STEPS[event.key];
        if (step === undefined) return;
        // En un botón, Intro y espacio lo pulsan.
        if (/^( |Enter)$/.test(event.key) && (event.target as Element).closest('a, button, summary')) return;
        event.preventDefault();
        go(event.key === ' ' && event.shiftKey ? -1 : step);
      }}
      onPointerMove={() => {
        setIdle(false);
        rest();
      }}
    >
      <div ref={stage} className="present-stage" tabIndex={-1} data-idle={idle || undefined}>
        <div
          ref={frame}
          className="present-frame"
          onPointerDown={(event) => {
            pressed.current = { x: event.clientX, y: event.clientY };
          }}
          onPointerUp={onPointerUp}
          onPointerCancel={() => {
            pressed.current = null;
          }}
          onClick={(event) => {
            const link = (event.target as Element).closest('a[href^="#"]');
            if (!link) return;
            event.preventDefault();
            follow(link);
          }}
        >
          <div
            ref={content}
            className="md-content"
            data-design={theme.design}
            data-section={slides?.[index]?.[0]?.matches('h2') || undefined}
          />
        </div>
        {message && (
          <p className="present-message" role={failed ? 'alert' : 'status'}>
            {message}
          </p>
        )}
        <div className="present-controls">
          {total > 0 && (
            <>
              <IconButton
                label={c.previous}
                aria-disabled={index === 0}
                onClick={() => {
                  go(-1);
                }}
              >
                <ChevronLeft {...ICON.modal} />
              </IconButton>
              <p aria-live="polite">
                <span className="visually-hidden">{c.slide(index + 1, total)}</span>
                <span aria-hidden="true">
                  {index + 1} / {total}
                </span>
              </p>
              <IconButton
                label={c.next}
                aria-disabled={index === total - 1}
                onClick={() => {
                  go(1);
                }}
              >
                <ChevronRight {...ICON.modal} />
              </IconButton>
            </>
          )}
          {document.fullscreenEnabled && (
            <IconButton label={c.fullscreen} keys="F" onClick={toggleFullscreen}>
              <Maximize {...ICON.header} />
            </IconButton>
          )}
          <IconButton label={c.exitPresentation} keys="Esc" onClick={close}>
            <X {...ICON.modal} />
          </IconButton>
        </div>
        <div
          className="present-progress"
          style={{ '--done': total > 0 ? (index + 1) / total : 0 } as CSSProperties}
        />
      </div>
    </dialog>
  );
}
