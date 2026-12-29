import { type SyntheticEvent, useId, useRef, useState } from 'react';
import { setDocumentTheme } from '../documents/actions';
import { DEFAULT_THEME, MAX_NAME } from '../documents/model';
import { session, useReadOnly } from '../documents/session';
import { useI18n } from '../i18n';
import { type StudioDictionary, useStudioI18n } from '../i18n/studio';
import { openDialog } from '../state/dialog';
import { usePreferences } from '../state/preferences';
import type { DocumentTheme, HeadingStyle, ThemeDesign } from '../types';
import { downloadTheme, importTheme, isPreset, saveTheme } from './actions';
import { contrast, parseColor } from './color';
import { FONTS, SYSTEM_FONTS } from './fonts';
import {
  COLOR_FIELDS,
  DESIGNS,
  FONT_FIELDS,
  HEADING_STYLES,
  LIMITS,
  SIZE_FIELDS,
  type ThemeError,
} from './format';
import { customThemes, PRESET_NAMES } from './library';
import { PRESETS, resolveTheme } from './presets';
import { ThemeSample } from './ThemeSample';
import './themes.css';

/** Cambios sin guardar de cada tema. Siguen aquí si se cierra la ventana y se vuelve a abrir. */
const drafts = new Map<string, DocumentTheme>();

type Colors = DocumentTheme['colors'];

/** Colores de texto y el fondo sobre el que se leen. */
const PAIRS: [keyof Colors, keyof Colors][] = [
  ['text', 'background'],
  ['heading', 'background'],
  ['link', 'background'],
  ['codeText', 'codeBackground'],
];

const KNOWN_FONTS = new Set<string>(Object.values(FONTS));

/** Nombre y lista de cada fuente que lleva la aplicación. */
const OWN_FONTS = Object.entries(FONTS)
  .filter(([font]) => !(SYSTEM_FONTS as readonly string[]).includes(font))
  .map(([, stack]) => [(stack.split(',')[0] ?? '').replaceAll("'", ''), stack] as const);

interface ColorFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
}

function ColorField({ label, value, onChange }: ColorFieldProps) {
  const s = useStudioI18n();
  const id = useId();
  // Lo que se está escribiendo, mientras se escribe o si no es un color.
  const [text, setText] = useState<string | null>(null);
  const invalid = text !== null && parseColor(text) === null;
  return (
    <div className="theme-color">
      <label htmlFor={id}>{label}</label>
      <input
        type="color"
        aria-label={s.pickColor(label)}
        value={value}
        onChange={(event) => {
          setText(null);
          onChange(event.target.value);
        }}
      />
      <input
        id={id}
        className="input"
        autoComplete="off"
        spellCheck={false}
        value={text ?? value}
        aria-invalid={invalid}
        aria-describedby={invalid ? `${id}-error` : undefined}
        onChange={(event) => {
          setText(event.target.value);
          const color = parseColor(event.target.value);
          if (color) onChange(color);
        }}
        onBlur={() => {
          if (!invalid) setText(null);
        }}
      />
      {invalid && (
        <p id={`${id}-error`} className="theme-error">
          {s.colorInvalid}
        </p>
      )}
    </div>
  );
}

function Fields({
  theme,
  onChange,
}: {
  theme: DocumentTheme;
  onChange: (theme: DocumentTheme) => void;
}) {
  const s = useStudioI18n();
  const { locale } = usePreferences();
  const id = useId();
  const { colors, typography } = theme;
  const setDesign = (design: ThemeDesign | undefined) => {
    const next = { ...theme };
    if (design) next.design = design;
    else delete next.design;
    onChange(next);
  };
  const setTypography = (patch: Partial<DocumentTheme['typography']>) => {
    onChange({ ...theme, typography: { ...typography, ...patch } });
  };
  const low = PAIRS.map(([color, on]) => ({ color, ratio: contrast(colors[color], colors[on]) })).filter(
    ({ ratio }) => ratio < 4.5,
  );
  // Hacia abajo: 4,49 no puede aparecer como 4,5.
  const format = new Intl.NumberFormat(locale, { maximumFractionDigits: 1, roundingMode: 'floor' });
  return (
    <>
      <fieldset className="theme-group">
        <legend>{s.design}</legend>
        <p className="hint">{s.designHint}</p>
        <div className="fields">
          <label htmlFor={`${id}-design`}>{s.basedOn}</label>
          <select
            id={`${id}-design`}
            className="select"
            value={theme.design ?? ''}
            onChange={(event) => {
              setDesign(DESIGNS.find((design) => design === event.target.value));
            }}
          >
            {DESIGNS.map((design) => (
              <option key={design} value={design}>
                {PRESET_NAMES[design]}
              </option>
            ))}
            <option value="">{s.basicDesign}</option>
          </select>
          {!theme.design && (
            <>
              <label htmlFor={`${id}-heading-style`}>{s.headingStyle}</label>
              <select
                id={`${id}-heading-style`}
                className="select"
                value={theme.headingStyle}
                onChange={(event) => {
                  onChange({ ...theme, headingStyle: event.target.value as HeadingStyle });
                }}
              >
                {HEADING_STYLES.map((style) => (
                  <option key={style} value={style}>
                    {s.headingStyles[style]}
                  </option>
                ))}
              </select>
            </>
          )}
        </div>
      </fieldset>
      <fieldset className="theme-group">
        <legend>{s.colors}</legend>
        <p className="hint">{s.colorHint}</p>
        {theme.night && <p className="hint">{s.nightHint}</p>}
        <div className="theme-colors">
          {COLOR_FIELDS.map((field) => (
            <ColorField
              key={field}
              label={s.colorNames[field]}
              value={colors[field]}
              onChange={(color) => {
                const next = { ...theme, colors: { ...colors, [field]: color } };
                delete next.night;
                onChange(next);
              }}
            />
          ))}
        </div>
        <div role="status">
          {low.map(({ color, ratio }) => (
            <p key={color} className="theme-error">
              {s.lowContrast(s.colorNames[color], format.format(ratio))}
            </p>
          ))}
        </div>
      </fieldset>
      <fieldset className="theme-group">
        <legend>{s.typography}</legend>
        <div className="fields">
          {FONT_FIELDS.map((field) => {
            const value = typography[field];
            return [
              <label key={`${field}-label`} htmlFor={`${id}-${field}`}>
                {s.typographyNames[field]}
              </label>,
              <select
                key={field}
                id={`${id}-${field}`}
                className="select"
                value={value}
                onChange={(event) => {
                  setTypography({ [field]: event.target.value });
                }}
              >
                <optgroup label={s.ownFonts}>
                  {OWN_FONTS.map(([name, stack]) => (
                    <option key={name} value={stack}>
                      {name}
                    </option>
                  ))}
                </optgroup>
                <optgroup label={s.systemFonts}>
                  {SYSTEM_FONTS.map((font) => (
                    <option key={font} value={FONTS[font]}>
                      {s.fonts[font]}
                    </option>
                  ))}
                </optgroup>
                {/* Un tema importado puede traer otra. */}
                {!KNOWN_FONTS.has(value) && <option>{value}</option>}
              </select>,
            ];
          })}
          {SIZE_FIELDS.map((field) => [
            <label key={`${field}-label`} htmlFor={`${id}-${field}`}>
              {s.typographyNames[field]}
            </label>,
            <span key={field} className="theme-range">
              <input
                id={`${id}-${field}`}
                type="range"
                {...LIMITS[field]}
                value={typography[field]}
                onChange={(event) => {
                  setTypography({ [field]: Number(event.target.value) });
                }}
              />
              <output htmlFor={`${id}-${field}`}>
                {typography[field].toLocaleString(locale)}
                {field === 'lineHeight' ? '' : ' px'}
              </output>
            </span>,
          ])}
        </div>
      </fieldset>
    </>
  );
}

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
        <Fields key={stored.id} theme={theme} onChange={change} />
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
