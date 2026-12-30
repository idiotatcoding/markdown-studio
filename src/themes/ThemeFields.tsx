import { useId, useState } from 'react';
import { useStudioI18n } from '../i18n/studio';
import { usePreferences } from '../state/preferences';
import type { DocumentTheme, HeadingStyle, ThemeDesign } from '../types';
import { contrast, parseColor } from './color';
import { FONTS, SYSTEM_FONTS } from './fonts';
import { COLOR_FIELDS, DESIGNS, FONT_FIELDS, HEADING_STYLES, LIMITS, SIZE_FIELDS } from './format';
import { PRESET_NAMES } from './library';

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

/** Los campos de un tema: diseño, colores y letra. */
export function ThemeFields({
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
