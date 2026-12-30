import { useEffect, useRef } from 'react';
import { closeDialog } from '../state/dialog';

/** La pantalla no se apaga mientras se habla. */
export function useAwake(): void {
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
export function useFullscreen(element: () => HTMLElement | null, onLeave: () => void) {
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
export function closeFullscreen(): void {
  if (document.fullscreenElement) document.exitFullscreen().then(closeDialog, closeDialog);
  else closeDialog();
}
