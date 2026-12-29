import { type ComponentType, useEffect, useState } from 'react';

const FAILURE_DELAY = 300;

/**
 * Como `React.lazy`, pero un fallo de descarga se puede reintentar: llega al Error Boundary y al
 * montarlo de nuevo se vuelve a pedir.
 */
export function lazyComponent<P extends object>(
  load: () => Promise<{ default: ComponentType<P> }>,
): ComponentType<P> {
  let ready: ComponentType<P> | null = null;
  return function Lazy(props: P) {
    const [state, setState] = useState<{ failed: boolean; Component: ComponentType<P> | null }>({
      failed: false,
      Component: ready,
    });
    useEffect(() => {
      if (state.Component) return;
      let current = true;
      load().then(
        (module) => {
          ready = module.default;
          if (current) setState({ failed: false, Component: module.default });
        },
        () => {
          // Al recargar, Safari corta las descargas: no debe parecer un fallo mientras se sale.
          setTimeout(() => {
            if (current) setState({ failed: true, Component: null });
          }, FAILURE_DELAY);
        },
      );
      return () => {
        current = false;
      };
    }, [state.Component]);
    if (state.failed) throw new Error('No se ha podido descargar esta parte de la aplicación');
    return state.Component ? <state.Component {...props} /> : null;
  };
}
