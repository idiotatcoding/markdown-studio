import { useDeferredValue } from 'react';
import { useI18n } from '../i18n';
import { useDraftText } from '../state/draft';
import { ErrorBoundary } from '../ui/ErrorBoundary';
import { ErrorNotice } from '../ui/ErrorNotice';

/** Texto plano hasta que la Fase 2 añada el renderizado en worker y SafeHtml. */
function PlainPreview() {
  const t = useI18n();
  const text = useDeferredValue(useDraftText());
  if (text.trim() === '') return <p className="preview-empty">{t.previewEmpty}</p>;
  return (
    <>
      <p className="preview-label">{t.previewPlain}</p>
      <pre className="preview-plain">{text}</pre>
    </>
  );
}

export function PreviewPane({ hidden }: { hidden: boolean }) {
  const t = useI18n();
  return (
    // Región con scroll: necesita foco para desplazarse con el teclado.
    <section className="pane pane-preview" aria-label={t.viewPreview} hidden={hidden} tabIndex={0}>
      <ErrorBoundary
        fallback={(retry) => <ErrorNotice message={t.errorPreview} onRetry={retry} />}
      >
        <PlainPreview />
      </ErrorBoundary>
    </section>
  );
}
