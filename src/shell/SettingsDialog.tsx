import { openGuide } from '../documents/guide';
import { useI18n } from '../i18n';
import { useVaultI18n } from '../i18n/vault';
import { closeDialog, openDialog } from '../state/dialog';
import { setPreferences, TEXT_SIZES, usePreferences } from '../state/preferences';
import { ErrorBoundary } from '../ui/ErrorBoundary';
import { lazyComponent } from '../ui/lazy';
import { LocaleSelect, ThemeSelect } from './PreferenceSelects';

const ReminderSettings = lazyComponent(() => import('../backup/ReminderSettings'));
const SyncSettings = lazyComponent(() => import('../sync/SyncSettings'));

/** Se consultan poco: aquí no quitan sitio a los documentos en la barra lateral. */
const MORE = ['diagnostics', 'accessibility', 'about'] as const;

export default function SettingsDialog() {
  const t = useI18n();
  const v = useVaultI18n();
  const { spellcheck, textSize } = usePreferences();
  return (
    <>
      <div className="fields">
        <label htmlFor="settings-theme">{t.appTheme}</label>
        <ThemeSelect id="settings-theme" />
        <label htmlFor="settings-locale">{t.language}</label>
        <LocaleSelect id="settings-locale" />
        <label htmlFor="settings-text-size">{v.textSize}</label>
        <select
          id="settings-text-size"
          className="select"
          value={textSize}
          onChange={(event) => {
            setPreferences({ textSize: Number(event.target.value) });
          }}
        >
          {TEXT_SIZES.map((size) => (
            <option key={size} value={size}>
              {size === 100 ? v.normalSize : `${size} %`}
            </option>
          ))}
        </select>
        <label htmlFor="settings-spellcheck">{t.spellcheck}</label>
        <input
          id="settings-spellcheck"
          type="checkbox"
          checked={spellcheck}
          onChange={(event) => {
            setPreferences({ spellcheck: event.target.checked });
          }}
        />
      </div>
      {/* Aparte: si no se puede descargar, el resto de los ajustes sigue. */}
      <ErrorBoundary fallback={() => null}>
        <ReminderSettings />
      </ErrorBoundary>
      <ErrorBoundary fallback={() => null}>
        <SyncSettings />
      </ErrorBoundary>
      <div className="settings-more">
        <button
          type="button"
          className="button"
          onClick={() => {
            closeDialog();
            void openGuide();
          }}
        >
          {v.guide}
        </button>
        {MORE.map((name) => (
          <button
            key={name}
            type="button"
            className="button"
            aria-haspopup="dialog"
            onClick={() => {
              openDialog({ name });
            }}
          >
            {t[name]}
          </button>
        ))}
      </div>
    </>
  );
}
