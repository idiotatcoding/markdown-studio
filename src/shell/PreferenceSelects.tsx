import { setDocumentTheme } from '../documents/actions';
import { DEFAULT_THEME } from '../documents/model';
import { session, useReadOnly } from '../documents/session';
import { useI18n } from '../i18n';
import { setPreferences, usePreferences } from '../state/preferences';
import { customThemes, PRESET_NAMES } from '../themes/library';
import type { AppTheme, Locale } from '../types';

export function ThemeSelect({ id }: { id?: string }) {
  const t = useI18n();
  return (
    <select
      id={id}
      className="select"
      aria-label={id ? undefined : t.appTheme}
      title={id ? undefined : t.appTheme}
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

/** Desactivado cuando el documento no se puede cambiar. */
export function DocumentThemeSelect() {
  const t = useI18n();
  const { doc } = session.use();
  const readOnly = useReadOnly();
  const custom = customThemes.use();
  const id = doc?.temaId ?? DEFAULT_THEME;
  const known = Object.hasOwn(PRESET_NAMES, id) || custom?.some((theme) => theme.id === id);
  return (
    <select
      className="select"
      aria-label={t.documentTheme}
      title={t.documentTheme}
      disabled={!doc || readOnly}
      // Mientras se leen los temas propios no se muestra ninguno.
      value={known ? id : custom ? DEFAULT_THEME : ''}
      onChange={(event) => {
        if (doc) void setDocumentTheme(doc.id, event.target.value);
      }}
    >
      {!known && !custom && <option value="" />}
      {Object.entries(PRESET_NAMES).map(([value, name]) => (
        <option key={value} value={value}>
          {name}
        </option>
      ))}
      {custom && custom.length > 0 && (
        <optgroup label={t.customThemes}>
          {custom.map(({ id: value, nombre }) => (
            <option key={value} value={value}>
              {nombre}
            </option>
          ))}
        </optgroup>
      )}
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
