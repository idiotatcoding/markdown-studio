import { useDeferredValue, useMemo } from 'react';
import { useI18n } from '../i18n';
import { useDraftText } from '../state/draft';
import { computeStats } from '../state/stats';
import { SaveStatus } from './SaveStatus';

/** `showSave`: con la barra lateral a la vista, el estado de guardado ya está en su pie. */
export function StatusBar({ showSave, shortcuts }: { showSave: boolean; shortcuts: boolean }) {
  const t = useI18n();
  const text = useDeferredValue(useDraftText());
  const stats = useMemo(() => computeStats(text), [text]);
  return (
    <footer className="status-bar">
      {showSave && <SaveStatus />}
      <ul className="stats" aria-label={t.statistics}>
        <li>{t.words(stats.words)}</li>
        <li>{t.characters(stats.characters)}</li>
        <li>{t.readingTime(stats.readingMinutes)}</li>
      </ul>
      {shortcuts && (
        <p>
          <kbd>{t.searchShortcut}</kbd> {t.searchAll}
        </p>
      )}
    </footer>
  );
}
