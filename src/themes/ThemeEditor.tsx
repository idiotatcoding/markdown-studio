import { type SyntheticEvent, useId, useRef, useState } from 'react';
import { setDocumentTheme } from '../documents/actions';
import { DEFAULT_THEME, MAX_NAME } from '../documents/model';
import { session, useReadOnly } from '../documents/session';
import { useI18n } from '../i18n';
import { type StudioDictionary, useStudioI18n } from '../i18n/studio';
import { openDialog } from '../state/dialog';
import type { DocumentTheme } from '../types';
import { downloadTheme, importTheme, isPreset, saveTheme } from './actions';
import type { ThemeError } from './format';
import { customThemes } from './library';
import { PRESETS, resolveTheme } from './presets';
import { ThemeFields } from './ThemeFields';
import { ThemeSample } from './ThemeSample';
import './themes.css';

/** Cambios sin guardar de cada tema. Siguen aquí si se cierra la ventana y se vuelve a abrir. */
const drafts = new Map<string, DocumentTheme>();

const explain = (failure: ThemeError, s: StudioDictionary): string =>
  failure.error === 'invalid' ? s.themeInvalid(failure.field) : s.themeErrors[failure.error];

export default function ThemeEditor() {
  const t = useI18n();
  const s = useStudioI18n();
  const id = useId();
  const file = useRef<HTMLInputElement>(null);
  const custom = customThemes.use() ?? [];
  const { doc } = session.use();
  const readOnly = useReadOnly();
  const [selected, setSelected] = useState(doc?.temaId ?? DEFAULT_THEME);
  const [, setVersion] = useState(0);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const stored = resolveTheme(selected, custom);
  const preset = isPreset(stored.id);
  const draft = drafts.get(stored.id);
  const theme = draft ?? (preset ? { ...stored, nombre: s.copyOf(stored.nombre) } : stored);

  const change = (next: DocumentTheme | null) => {
    if (next) drafts.set(stored.id, next);
    else drafts.delete(stored.id);
    setVersion((version) => version + 1);
    setStatus('');
    setError('');
  };
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setStatus('');
    setError('');
    await work();
    setBusy(false);
  };
  /** Muestra el tema recién guardado y lo pone en el documento abierto. */
  const use = async (saved: DocumentTheme | null) => {
    if (!saved) return;
    setSelected(saved.id);
    setStatus(s.themeSaved(saved.nombre));
    if (doc && !readOnly) await setDocumentTheme(doc.id, saved.id);
  };

  const save = (event: SyntheticEvent) => {
    event.preventDefault();
    if (!theme.nombre.trim()) return;
    void run(async () => {
      const saved = await saveTheme(theme, preset ? undefined : theme.id);
      if (saved) drafts.delete(stored.id);
      await use(saved);
    });
  };

  return (
    <form className="theme-editor" onSubmit={save}>
      <div className="theme-form">
        <label htmlFor={`${id}-theme`}>{s.theme}</label>
        <select
          id={`${id}-theme`}
          className="select"
          value={stored.id}
          onChange={(event) => {
            setSelected(event.target.value);
            setStatus('');
            setError('');
          }}
        >
          <optgroup label={s.presets}>
            {PRESETS.map((other) => (
              <option key={other.id} value={other.id}>
                {other.nombre}
              </option>
            ))}
          </optgroup>
          {custom.length > 0 && (
            <optgroup label={t.customThemes}>
              {custom.map((other) => (
                <option key={other.id} value={other.id}>
                  {other.nombre}
                </option>
              ))}
            </optgroup>
          )}
        </select>
        <div className="theme-actions">
          {!preset && (
            <button
              type="button"
              className="button"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await use(await saveTheme({ ...theme, nombre: s.copyOf(theme.nombre) }));
                })
              }
            >
              {s.duplicate}
            </button>
          )}
          <button
            type="button"
            className="button"
            onClick={() => void downloadTheme(preset && !draft ? stored : theme)}
          >
            {s.exportJson}
          </button>
          <button type="button" className="button" onClick={() => file.current?.click()}>
            {s.importJson}
          </button>
          <input
            ref={file}
            type="file"
            hidden
            accept=".json,application/json"
            aria-label={s.themeFile}
            onChange={(event) => {
              const [chosen] = event.target.files ?? [];
              event.target.value = '';
              if (!chosen) return;
              void run(async () => {
                const result = await importTheme(chosen);
                if (result && 'error' in result) setError(explain(result, s));
                else await use(result);
              });
            }}
          />
          {!preset && (
            <button
              type="button"
              className="button"
              onClick={() => {
                openDialog({ name: 'deleteTheme', themeId: stored.id });
              }}
            >
              {t.deleteTheme}
            </button>
          )}
        </div>
        {error && (
          <p role="alert" className="theme-error">
            {error}
          </p>
        )}
        {preset && <p className="hint">{s.presetHint}</p>}
        <label htmlFor={`${id}-name`}>{s.name}</label>
        <input
          id={`${id}-name`}
          className="input"
          autoComplete="off"
          required
          maxLength={MAX_NAME}
          value={theme.nombre}
          onChange={(event) => {
            change({ ...theme, nombre: event.target.value });
          }}
        />
        <ThemeFields key={stored.id} theme={theme} onChange={change} />
      </div>
      <ThemeSample theme={theme} />
      <div className="theme-footer">
        <p role="status">{status || (doc && !readOnly ? s.saveHint : '')}</p>
        {draft && (
          <button
            type="button"
            className="button"
            onClick={() => {
              change(null);
            }}
          >
            {s.discard}
          </button>
        )}
        <button type="submit" className="button button-primary" disabled={busy}>
          {preset ? s.saveAsNew : s.saveTheme}
        </button>
      </div>
    </form>
  );
}
