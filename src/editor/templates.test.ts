import { afterEach, describe, expect, it, vi } from 'vitest';
import { dictionaries } from '../i18n';
import { navigationDictionaries } from '../i18n/navigation';
import { type TemplateId, templateText } from './templates';

const ids = Object.keys(dictionaries.es.templates) as TemplateId[];

/** Encabezados, tareas y filas de tabla, sin su texto. */
const outline = (text: string) =>
  text.split('\n').flatMap((line) => /^(?:#+(?= )|- \[[ x]\]|\||```\w*|> \[!\w+\])/.exec(line)?.[0] ?? []);

afterEach(() => {
  vi.useRealTimers();
});

describe('plantillas', () => {
  it.each(ids)('%s tiene la misma estructura en los dos idiomas', (id) => {
    const [es, en] = [templateText(id, 'es'), templateText(id, 'en')];
    expect(es).toMatch(/^(# |---\n)/);
    expect(outline(es).length).toBeGreaterThan(0);
    expect(outline(en)).toEqual(outline(es));
    expect(en).not.toBe(es);
  });

  it('cada una tiene su nombre, su descripción y su comando, sin repetir', () => {
    for (const locale of ['es', 'en'] as const) {
      const { templates, slashTemplates } = dictionaries[locale];
      const { templateDetails } = navigationDictionaries[locale];
      for (const texts of [templates, slashTemplates, templateDetails]) {
        expect(Object.keys(texts)).toEqual(ids);
        expect(new Set(Object.values(texts)).size).toBe(ids.length);
      }
      // Lo que admite la lista que se abre al escribir `/`.
      for (const command of Object.values(slashTemplates)) expect(command).toMatch(/^\/[\p{L}-]+$/u);
    }
  });

  it.each([
    ['2026-12-28', '2026-12-28'],
    ['2026-12-31', '2026-12-28'],
    ['2027-01-03', '2026-12-28'],
  ])('el %s usa la fecha del dispositivo y el lunes de su semana', (day, monday) => {
    vi.useFakeTimers({ now: new Date(`${day}T23:30:00`) });
    expect(templateText('meeting', 'es')).toContain(day);
    expect(templateText('week', 'es')).toContain(`# Semana del ${monday}\n`);
  });
});
