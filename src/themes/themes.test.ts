import { beforeEach, describe, expect, it } from 'vitest';
import { oldestPendingChange } from '../backup/reminder';
import { sha256 } from '../storage/hash';
import { clearDatabase } from '../test/database';
import type { DocumentTheme, ThemeDesign } from '../types';
import { deleteTheme, importTheme, saveTheme } from './actions';
import { contrast, isDark, mix, parseColor, readable } from './color';
import { DESIGN_CSS } from './designs';
import { filesOf, FONTS, parseFont } from './fonts';
import { DESIGNS, FONT_FIELDS, MAX_THEME_BYTES, parseTheme, parseThemeFile, serializeTheme } from './format';
import { customThemes, loadThemes, PRESET_NAMES } from './library';
import { PRESETS, resolveTheme } from './presets';
import { themeVariables } from './variables';

const anden = PRESETS.find(({ id }) => id === 'anden') as DocumentTheme;

describe('colores', () => {
  it.each([
    ['#ABC', '#aabbcc'],
    [' #1d6fe2 ', '#1d6fe2'],
    ['rgb(29, 111, 226)', '#1d6fe2'],
    ['rgb(100% 0% 50%)', '#ff0080'],
    ['rgb(300, -5, 0)', '#ff0000'],
    ['hsl(120, 100%, 25%)', '#008000'],
    ['hsl(-120deg 100% 50%)', '#0000ff'],
  ])('convierte %s', (raw, expected) => {
    expect(parseColor(raw)).toBe(expected);
  });

  it.each([
    'red',
    '#12345',
    '#11223344',
    'rgb(1, 2)',
    'rgba(1, 2, 3, 0.5)',
    'var(--x)',
    '#fff;}body{display:none',
    'url(https://example.com)',
    `rgb(${'1'.repeat(200)}, 0, 0)`,
    '',
  ])('rechaza %s', (raw) => {
    expect(parseColor(raw)).toBeNull();
  });

  it('calcula el contraste de WCAG y corrige solo lo necesario', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21);
    expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
    expect(readable('#123456', '#ffffff')).toBe('#123456');
    for (const background of ['#ffffff', '#000000', '#777777', '#1d6fe2']) {
      expect(contrast(readable('#808080', background), background)).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('fuentes', () => {
  it('admite listas de nombres y nada más', () => {
    for (const font of Object.values(FONTS)) expect(parseFont(font)).toBe(font);
    expect(parseFont('"Fira Code",monospace')).toBe('"Fira Code", monospace');
    for (const font of ['', 'a;b', 'url(x)', "'a", 'a}', 'a, ', 'x</style>', 'a\\62', 'a'.repeat(201)]) {
      expect(parseFont(font), font).toBeNull();
    }
  });
});

describe('temas de serie', () => {
  it('son válidos, en el mismo orden y con nombre propio', () => {
    expect(PRESETS.map(({ id }) => id)).toEqual(Object.keys(PRESET_NAMES));
    for (const { id, ...fields } of PRESETS) expect(parseTheme(fields), id).toEqual(fields);
  });

  it.each(PRESETS.map((theme) => [theme.nombre, theme] as const))(
    '%s se lee con un contraste de 4.5:1',
    (_name, theme) => {
      const css = themeVariables(theme);
      const page = ['--text', '--text-muted', '--md-heading', '--md-link'];
      const callouts = ['note', 'tip', 'important', 'warning', 'caution'].map((kind) => `--callout-${kind}`);
      const code = ['keyword', 'string', 'number', 'type', 'name', 'comment'].map((kind) => `--syntax-${kind}`);
      const check = (names: string[], background: string, ratio = 4.5) => {
        for (const name of names) {
          const value = contrast(css[name] ?? '', css[background] ?? '');
          expect(value, `${name} sobre ${background}`).toBeGreaterThanOrEqual(ratio);
        }
      };
      check([...page, ...callouts, '--warning'], '--surface');
      check([...page, ...callouts], '--surface-subtle');
      check([...code, '--md-code-text'], '--md-code-background');
      check(['--accent', '--focus'], '--surface', 3);
      check(['--on-accent'], '--accent');
      // Donde más se aclara el fondo con la retícula de Cianotipo y la luz de Revelado.
      const lit = mix(theme.colors.background, theme.colors.accent, 0.21);
      if (isDark(theme.colors.background)) expect(contrast(theme.colors.text, lit)).toBeGreaterThan(4.5);
    },
  );

  it('los retirados se muestran con el más parecido y los que no existen, con Andén', () => {
    expect(resolveTheme('things', []).id).toBe('anden');
    expect(resolveTheme('academic', []).id).toBe('rubrica');
    expect(resolveTheme('nord', []).id).toBe('cianotipo');
    expect(resolveTheme('dracula', []).id).toBe('revelado');
    expect(resolveTheme('eliminado', []).id).toBe('anden');
    for (const id of ['constructor', '__proto__']) expect(resolveTheme(id, []).id).toBe('anden');
    // Uno propio no puede suplantar a uno de serie, tampoco a los retirados.
    expect(resolveTheme('cianotipo', [{ ...anden, id: 'cianotipo' }]).nombre).toBe('Cianotipo');
    expect(resolveTheme('nord', [{ ...anden, id: 'nord' }]).nombre).toBe('Cianotipo');
  });

  it('cada uno tiene su estructura y lleva sus fuentes en la aplicación', () => {
    expect(PRESETS.map(({ design }) => design)).toEqual(DESIGNS);
    for (const { id, typography } of PRESETS) {
      expect(DESIGN_CSS[id as ThemeDesign]).toContain(`[data-design='${id}']`);
      for (const field of FONT_FIELDS) expect(filesOf(typography[field]), field).not.toHaveLength(0);
    }
    expect(filesOf(FONTS.system)).toEqual([]);
  });
});

describe('archivo de tema', () => {
  const file = async (change: (json: Record<string, unknown>) => void) => {
    const json = JSON.parse(await serializeTheme(anden)) as Record<string, unknown>;
    change(json);
    return JSON.stringify(json);
  };

  it('va y vuelve igual, con su suma y sin el id', async () => {
    const text = await serializeTheme(anden);
    const json = JSON.parse(text) as Record<string, unknown>;
    expect(json).toMatchObject({ version: '1.0', type: 'markdown-studio-theme' });
    expect(json.checksum).toBe(await sha256(JSON.stringify(json.theme)));
    expect(json.theme).not.toHaveProperty('id');
    expect({ ...(await parseThemeFile(text)), id: 'anden' }).toEqual(anden);
  });

  it('la suma es opcional, pero si está tiene que coincidir', async () => {
    const edited = (json: Record<string, unknown>) => {
      (json.theme as DocumentTheme).nombre = 'Otro';
    };
    expect(await parseThemeFile(await file(edited))).toEqual({ error: 'checksum' });
    const text = await file((json) => {
      edited(json);
      delete json.checksum;
    });
    expect(await parseThemeFile(text)).toMatchObject({ nombre: 'Otro' });
  });

  it('rechaza otros archivos, versiones y tamaños', async () => {
    expect(await parseThemeFile('{')).toEqual({ error: 'not-a-theme' });
    expect(await parseThemeFile('[]')).toEqual({ error: 'not-a-theme' });
    expect(await parseThemeFile(await file((json) => (json.type = 'otro')))).toEqual({
      error: 'not-a-theme',
    });
    expect(await parseThemeFile(await file((json) => (json.version = '2.0')))).toEqual({
      error: 'newer-version',
    });
    const text = await serializeTheme({ ...anden, nombre: 'Tema' }); // Un byte por letra.
    expect(await parseThemeFile(text.padEnd(MAX_THEME_BYTES))).toMatchObject({ nombre: 'Tema' });
    expect(await parseThemeFile(text.padEnd(MAX_THEME_BYTES + 1))).toEqual({ error: 'too-large' });
  });

  it('dice qué dato falta o no es válido', () => {
    const { colors, typography } = anden;
    const cases: [string, unknown][] = [
      ['theme', null],
      ['nombre', { ...anden, nombre: ' ' }],
      ['design', { ...anden, design: 'otro' }],
      ['headingStyle', { ...anden, headingStyle: 'x' }],
      ['colors', { ...anden, colors: [] }],
      ['colors.link', { ...anden, colors: { ...colors, link: 'expression(1)' } }],
      ['colors.text', { ...anden, colors: { ...colors, text: undefined } }],
      ['typography.bodyFont', { ...anden, typography: { ...typography, bodyFont: 'a;b' } }],
      ['typography.fontSize', { ...anden, typography: { ...typography, fontSize: '16' } }],
      ['typography.maxWidth', { ...anden, typography: { ...typography, maxWidth: 1e9 } }],
      ['typography.lineHeight', { ...anden, typography: { ...typography, lineHeight: NaN } }],
    ];
    for (const [field, raw] of cases) expect(parseTheme(raw)).toEqual({ error: 'invalid', field });
  });
});

describe('temas propios', () => {
  beforeEach(async () => {
    await clearDatabase();
    await loadThemes();
  });

  it('se crean, se cambian y se eliminan, y cuentan para el recordatorio', async () => {
    const first = await saveTheme(anden);
    expect(first?.nombre).toBe('Andén (2)');
    expect(await oldestPendingChange()).not.toBeNull();
    const changed = await saveTheme({ ...anden, nombre: 'Mío' }, first?.id);
    expect(changed?.id).toBe(first?.id);
    expect(customThemes.get()).toEqual([changed]);
    // Guardarlo sin cambiar el nombre no lo numera.
    expect((await saveTheme({ ...anden, nombre: 'Mío' }, first?.id))?.nombre).toBe('Mío');
    await deleteTheme(first?.id ?? '');
    expect(customThemes.get()).toEqual([]);
    expect(await oldestPendingChange()).toBeNull();
  });

  it('importar crea siempre uno nuevo', async () => {
    const text = await serializeTheme({ ...anden, nombre: 'Mío' });
    const names = [];
    for (let n = 0; n < 2; n++) {
      const result = await importTheme(new File([text], 'mio.json'));
      names.push(result && 'nombre' in result ? result.nombre : result);
    }
    expect(names).toEqual(['Mío', 'Mío (2)']);
    expect(await importTheme(new File(['x'.repeat(MAX_THEME_BYTES + 1)], 'x.json'))).toEqual({
      error: 'too-large',
    });
  });
});
