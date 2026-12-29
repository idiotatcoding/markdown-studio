import { Check } from 'lucide-react';
import { useId, useLayoutEffect, useRef } from 'react';
import { setDocumentTheme } from '../documents/actions';
import { DEFAULT_THEME } from '../documents/model';
import { session, useReadOnly } from '../documents/session';
import { useI18n } from '../i18n';
import type { DocumentTheme } from '../types';
import { customThemes } from './library';
import { PRESETS, resolveTheme } from './presets';
import './themes.css';

/** Página en pequeño: un encabezado, dos líneas de texto y un enlace. */
function Thumbnail({ colors }: Pick<DocumentTheme, 'colors'>) {
  return (
    <span className="theme-page" style={{ background: colors.background }} aria-hidden="true">
      <span style={{ background: colors.heading, width: '55%', height: 5 }} />
      <span style={{ background: colors.text }} />
      <span style={{ background: colors.text, width: '80%' }} />
      <span style={{ background: colors.accent, width: '35%' }} />
    </span>
  );
}

export default function ThemePicker() {
  const t = useI18n();
  const name = useId();
  const { doc } = session.use();
  const readOnly = useReadOnly();
  const custom = customThemes.use() ?? [];
  const active = resolveTheme(doc?.temaId ?? DEFAULT_THEME, custom).id;
  const list = useRef<HTMLFieldSetElement>(null);

  // El tema del documento queda a la vista. Solo se desplaza la cuadrícula, no la barra lateral.
  useLayoutEffect(() => {
    const grid = list.current?.parentElement;
    const chosen = list.current?.querySelector('input:checked')?.parentElement;
    if (!grid || !chosen) return;
    const box = chosen.getBoundingClientRect();
    const { top, bottom } = grid.getBoundingClientRect();
    if (box.top < top) grid.scrollTop -= top - box.top;
    else if (box.bottom > bottom) grid.scrollTop += box.bottom - bottom;
  }, [active]);

  return (
    <fieldset ref={list} className="theme-options" disabled={!doc || readOnly}>
      <legend className="visually-hidden">{t.documentTheme}</legend>
      {[...PRESETS, ...custom].map((theme) => (
        <label key={theme.id} className="theme-option" title={theme.nombre}>
          <input
            type="radio"
            name={name}
            className="visually-hidden"
            checked={theme.id === active}
            onChange={() => {
              if (doc) void setDocumentTheme(doc.id, theme.id);
            }}
          />
          <Thumbnail colors={theme.colors} />
          <span className="theme-name">{theme.nombre}</span>
          {theme.id === active && (
            <span className="theme-check">
              <Check size={12} strokeWidth={3} aria-hidden="true" />
            </span>
          )}
        </label>
      ))}
    </fieldset>
  );
}
