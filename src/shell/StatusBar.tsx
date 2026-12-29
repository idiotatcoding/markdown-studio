import { useI18n } from '../i18n';
import { shortcut } from '../navigation/shortcuts';
import { openDialog } from '../state/dialog';
import { setPreferences, usePreferences } from '../state/preferences';
import { computeStats } from '../state/stats';
import { useDraft } from '../state/useDraft';
import { SaveStatus } from './SaveStatus';

/** `showSave`: con la barra lateral a la vista, el estado de guardado ya está en su pie. */
export function StatusBar({ showSave, shortcuts }: { showSave: boolean; shortcuts: boolean }) {
  const t = useI18n();
  const { panelOpen } = usePreferences();
  const stats = useDraft(computeStats);
  return (
    <footer className="status-bar">
      {showSave && <SaveStatus />}
      <ul className="stats" aria-label={t.statistics}>
        <li>{t.words(stats.words)}</li>
        <li>{t.characters(stats.characters)}</li>
        <li>{t.readingTime(stats.readingMinutes)}</li>
      </ul>
      {shortcuts && (
        <div className="shortcuts">
          {(
            [
              ['documents', t.openDocument, 'P'],
              ['commands', t.commands, 'K'],
              ['search', t.searchAll, 'Shift+F'],
            ] as const
          ).map(([name, label, keys]) => (
            <button
              key={name}
              type="button"
              aria-haspopup="dialog"
              onClick={() => {
                openDialog({ name });
              }}
            >
              <kbd>{shortcut(keys)}</kbd> {label}
            </button>
          ))}
          <button
            type="button"
            aria-expanded={panelOpen}
            onClick={() => {
              setPreferences({ panelOpen: !panelOpen });
            }}
          >
            {t.panel}
          </button>
        </div>
      )}
    </footer>
  );
}
