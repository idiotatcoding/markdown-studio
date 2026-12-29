import { useDraft } from '../state/useDraft';
import { ErrorBoundary } from '../ui/ErrorBoundary';
import { lazyComponent } from '../ui/lazy';
import { findFrontmatter } from './block';

const Properties = lazyComponent(() => import('./Properties'));

const yamlOf = (text: string) => findFrontmatter(text)?.yaml ?? null;

/** Solo en los documentos que tienen frontmatter. Si no se puede descargar, se edita en el texto. */
export function PropertiesRow() {
  const yaml = useDraft(yamlOf);
  if (yaml === null) return null;
  return (
    <ErrorBoundary fallback={() => null}>
      <Properties yaml={yaml} />
    </ErrorBoundary>
  );
}
