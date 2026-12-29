import { CircleAlert, CircleCheck } from 'lucide-react';
import { useDeferredValue, useMemo } from 'react';
import { useI18n } from '../i18n';
import { useDraftText } from '../state/draft';
import { computeStats } from '../state/stats';
import { ICON } from '../ui/icon';

export function StatusBar() {
  const t = useI18n();
  const text = useDeferredValue(useDraftText());
  const stats = useMemo(() => computeStats(text), [text]);
  const unsaved = text !== '';
  const Icon = unsaved ? CircleAlert : CircleCheck;
  return (
    <footer className="status-bar">
      <p className={unsaved ? 'save-state save-state-unsaved' : 'save-state'} aria-live="polite">
        <Icon {...ICON.chip} />
        <span>{unsaved ? t.statusMemory : t.statusClean}</span>
      </p>
      <ul className="stats" aria-label={t.statistics}>
        <li>{t.words(stats.words)}</li>
        <li>{t.characters(stats.characters)}</li>
        <li>{t.readingTime(stats.readingMinutes)}</li>
      </ul>
    </footer>
  );
}
