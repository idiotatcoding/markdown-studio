import { useI18n } from '../i18n';
import { setPreferences, usePreferences } from '../state/preferences';
import type { AppTheme, Locale } from '../types';

export function ThemeSelect({ id }: { id?: string }) {
  const t = useI18n();
  return (
    <select
      id={id}
      className="select"
      aria-label={id ? undefined : t.appTheme}
      value={usePreferences().theme}
      onChange={(event) => {
        setPreferences({ theme: event.target.value as AppTheme });
      }}
    >
      <option value="light">{t.themeLight}</option>
      <option value="dark">{t.themeDark}</option>
      <option value="system">{t.themeSystem}</option>
    </select>
  );
}

export function LocaleSelect({ id }: { id: string }) {
  return (
    <select
      id={id}
      className="select"
      value={usePreferences().locale}
      onChange={(event) => {
        setPreferences({ locale: event.target.value as Locale });
      }}
    >
      <option value="es" lang="es">
        Español
      </option>
      <option value="en" lang="en">
        English
      </option>
    </select>
  );
}
