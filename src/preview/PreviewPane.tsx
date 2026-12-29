import { useState } from 'react';
import { useI18n } from '../i18n';
import { ErrorBoundary } from '../ui/ErrorBoundary';
import { ErrorNotice } from '../ui/ErrorNotice';
import { lazyComponent } from '../ui/lazy';

const Preview = lazyComponent(() => import('./Preview'));

interface Props {
  hidden: boolean;
  split: boolean;
  dark: boolean;
}

export function PreviewPane({ hidden, split, dark }: Props) {
  const t = useI18n();
  // Se descarga al mostrarla por primera vez y después no se desmonta.
  const [shown, setShown] = useState(!hidden);
  if (!hidden && !shown) setShown(true);
  return (
    // Región con scroll: necesita foco para desplazarse con el teclado.
    <section className="pane pane-preview" aria-label={t.viewPreview} hidden={hidden} tabIndex={0}>
      <ErrorBoundary
        fallback={(retry) => <ErrorNotice message={t.errorPreview} onRetry={retry} />}
      >
        {shown && <Preview active={!hidden} split={split} dark={dark} />}
      </ErrorBoundary>
    </section>
  );
}
