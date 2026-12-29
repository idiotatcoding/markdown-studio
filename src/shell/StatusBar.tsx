import { useEffect, useState } from 'react';
import { useI18n } from '../i18n';
import { draftLength, getDraftText, subscribeDraft } from '../state/draft';
import { onPause } from '../state/onPause';
import { computeStats } from '../state/stats';
import { SaveStatus } from './SaveStatus';

/** Cuenta después de cada tecla, no durante: en un documento largo tarda varios milisegundos. */
function useStats() {
  const [stats, setStats] = useState(() => computeStats(getDraftText()));
  useEffect(() => {
    const update = () => {
      setStats(computeStats(getDraftText()));
    };
    const { run, stop } = onPause(update, draftLength);
    update(); // Puede haber cambiado entre el renderizado y este momento.
    const unsubscribe = subscribeDraft(run);
    return () => {
      stop();
      unsubscribe();
    };
  }, []);
  return stats;
}

/** `showSave`: con la barra lateral a la vista, el estado de guardado ya está en su pie. */
export function StatusBar({ showSave, shortcuts }: { showSave: boolean; shortcuts: boolean }) {
  const t = useI18n();
  const stats = useStats();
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
