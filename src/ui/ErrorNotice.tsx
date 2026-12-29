import { TriangleAlert } from 'lucide-react';
import { useI18n } from '../i18n';
import { ICON } from './icon';

export function ErrorNotice({ message, onRetry }: { message: string; onRetry: () => void }) {
  const t = useI18n();
  return (
    <div className="error-notice" role="alert">
      <TriangleAlert {...ICON.header} />
      <p>{message}</p>
      <button type="button" className="button" onClick={onRetry}>
        {t.retry}
      </button>
    </div>
  );
}
