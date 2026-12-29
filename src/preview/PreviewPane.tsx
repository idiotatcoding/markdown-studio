import { type ComponentType, useEffect, useState } from 'react';
import { useI18n } from '../i18n';
import { ErrorBoundary } from '../ui/ErrorBoundary';
import { ErrorNotice } from '../ui/ErrorNotice';

type PreviewProps = Parameters<(typeof import('./Preview'))['default']>[0];

/** Como `React.lazy`, pero un fallo de descarga se puede reintentar. */
function LazyPreview(props: PreviewProps) {
  const [loaded, setLoaded] = useState<{ Preview?: ComponentType<PreviewProps>; error?: unknown }>(
    {},
  );
  const { active } = props;
  useEffect(() => {
    if (!active) return;
    let current = true;
    import('./Preview').then(
      (module) => {
        if (current) setLoaded({ Preview: module.default });
      },
      (error: unknown) => {
        if (current) setLoaded({ error });
      },
    );
    return () => {
      current = false;
    };
  }, [active]);
  if (loaded.error) throw new Error('No se ha podido cargar la vista previa');
  return loaded.Preview ? <loaded.Preview {...props} /> : null;
}

interface Props {
  hidden: boolean;
  split: boolean;
  dark: boolean;
}

export function PreviewPane({ hidden, split, dark }: Props) {
  const t = useI18n();
  return (
    // Región con scroll: necesita foco para desplazarse con el teclado.
    <section className="pane pane-preview" aria-label={t.viewPreview} hidden={hidden} tabIndex={0}>
      <ErrorBoundary
        fallback={(retry) => <ErrorNotice message={t.errorPreview} onRetry={retry} />}
      >
        <LazyPreview active={!hidden} split={split} dark={dark} />
      </ErrorBoundary>
    </section>
  );
}
