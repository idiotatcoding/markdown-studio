import { afterEach, describe, expect, it, vi } from 'vitest';
import { PRESETS } from '../themes/presets';
import { TestWorker } from '../test/worker';
import type { DocumentTheme } from '../types';
import { safeFileName } from '../ui/download';
import { buildContent, type ExportJob } from './blocks';
import { baseName, exportDocument } from './exportDocument';
import { htmlFile } from './file';
import { fontsFor } from './fonts';
import { printContent } from './print';
import { fileCss } from './styles';

const theme = PRESETS.find(({ id }) => id === 'suizo') as DocumentTheme;
const { respond } = TestWorker;
const page = (n: string, total: string) => `"Página " ${n} " de " ${total}`;

afterEach(() => {
  TestWorker.respond = respond;
});

const build = (markdown: string, options: Partial<ExportJob> = {}) =>
  buildContent({
    markdown,
    locale: 'es',
    theme,
    target: 'html',
    signal: new AbortController().signal,
    onProgress: () => undefined,
    ...options,
  });

describe('nombre del archivo', () => {
  it('se sanea y no repite la extensión', () => {
    expect(baseName('notas.md')).toBe('notas');
    expect(baseName(' v1.2 ')).toBe('v1.2');
    expect(baseName('../../etc/pass:wd?')).toBe('-..-etc-pass-wd-');
    expect(baseName('.md')).toBe('markdown-studio');
    expect(safeFileName('CON')).toBe('_CON');
    expect(safeFileName('nul.txt')).toBe('_nul.txt');
    expect(safeFileName('factura\u202efdp.exe')).toBe('facturafdp.exe');
    expect(safeFileName('\u{20000}'.repeat(130))).toBe('\u{20000}'.repeat(120));
  });
});

describe('cancelación', () => {
  it('en el último paso tampoco descarga nada', async () => {
    const controller = new AbortController();
    const download = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    // Las fuentes son lo último que se lee.
    const reads = vi.spyOn(globalThis, 'fetch').mockImplementation(() => {
      controller.abort();
      return Promise.reject(new Error('sin red'));
    });
    const pending = exportDocument({
      name: 'nota',
      format: 'html',
      pdf: { cover: null, toc: false, numbers: false },
      markdown: 'uno',
      locale: 'es',
      theme,
      signal: controller.signal,
      onProgress: () => undefined,
    });
    await expect(pending).rejects.toHaveProperty('name', 'AbortError');
    expect(reads).toHaveBeenCalled();
    expect(download).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });
});

describe('contenido exportado', () => {
  it('es semántico y no arrastra nada de la aplicación', async () => {
    const { main } = await build(
      '# Uno\n\n## Dos\n\n- [x] hecha\n\n[ir](#dos) y nota[^1]\n\n```js\nlet a = 1;\n```\n\n[^1]: pie',
    );
    expect(main.querySelector('h2')?.id).toBe('dos');
    expect(main.querySelector('a')?.getAttribute('href')).toBe('#dos');
    const back = main.querySelector('.md-footnote-back')?.getAttribute('href')?.slice(1) ?? '';
    expect(main.querySelector(`[id="${back}"]`)).not.toBeNull();
    expect(main.querySelector('input')).toBeDisabled();
    expect(main.querySelector('.tok-keyword')?.textContent).toBe('let');
    expect(main.querySelector('[data-line], button')).toBeNull();
  });

  it('sanea el HTML del documento', async () => {
    const { main } = await build(
      '<img src=x onerror="alert(1)"><script>alert(1)</script>\n\n<p style="position:fixed">a</p>\n\n' +
        '<a href="javascript:alert(1)">b</a>\n\n<iframe src="https://example.com"></iframe><form></form>',
    );
    expect(main.outerHTML).not.toMatch(/script|onerror|style=|iframe|form/i);
  });

  it('conserva la alineación de las tablas con clases y su estilo', async () => {
    const { main } = await build(
      '| Izquierda | Centro | Derecha |\n|:--|:-:|--:|\n| a | b | c |',
    );
    expect([...main.querySelectorAll('td')].map((cell) => cell.outerHTML)).toEqual([
      '<td class="md-align-left">a</td>',
      '<td class="md-align-center">b</td>',
      '<td class="md-align-right">c</td>',
    ]);
    const css = fileCss(theme, { title: '', page });
    for (const side of ['left', 'center', 'right']) {
      expect(css).toMatch(new RegExp(`\\.md-align-${side}\\s*\\{\\s*text-align:\\s*${side}\\s*!important`));
    }
  });

  it('escribe las fórmulas en MathML, sin fuentes externas', async () => {
    const { main } = await build('$x^2$');
    expect(main.querySelector('math msup')).not.toBeNull();
    expect(main.querySelector('.katex-html')).toBeNull();
  });

  // Las del dispositivo se incrustan: lo cubre Playwright, porque fake-indexeddb no guarda Blob.
  it('cuenta las imágenes de internet y las que faltan', async () => {
    const { main, remoteImages, missingImages } = await build(
      '![web](https://example.com/a.png)\n\n![falta](asset:nada)',
    );
    expect(main.querySelector('img')?.getAttribute('src')).toBe('https://example.com/a.png');
    expect(main.querySelector('.md-image-broken')).toHaveTextContent('falta');
    expect([remoteImages, missingImages]).toEqual([1, 1]);
    expect(main.querySelector('[data-asset]')).toBeNull();
  });

  it('para imprimir abre los detalles y no repite los id de la vista previa', async () => {
    const { main } = await build('## Dos\n\n<details><summary>a</summary>b</details>', {
      target: 'print',
    });
    expect(main.querySelector('h2')?.id).toBe('print-dos');
    expect(main.querySelector('details')).toHaveAttribute('open');
  });

  it('informa del progreso y se cancela aunque el worker no responda', async () => {
    const steps = new Set<string>();
    await build('uno\n\n![a](https://example.com/a.png)', { onProgress: (step) => steps.add(step) });
    expect([...steps]).toEqual(['render', 'blocks', 'images']);

    TestWorker.respond = () => null;
    const controller = new AbortController();
    const pending = build('uno', { signal: controller.signal });
    controller.abort();
    await expect(pending).rejects.toBe(controller.signal.reason);
  });
});

describe('contenido para pegar en otra aplicación', () => {
  const paste = async (markdown: string) =>
    (await build(markdown, { target: 'paste' })).main.innerHTML;

  it('va sin nada de la aplicación y con el aspecto en cada elemento', async () => {
    const html = await paste(
      '# Uno\n\n[ir](#uno) y [web](https://example.com) y nota[^1]\n\n- [x] hecha\n- [ ] falta\n\n' +
        '| a |\n|--:|\n| 1 |\n\n```js\nlet a = 1;\n```\n\n> [!NOTE]\n> aviso\n\n[^1]: pie',
    );
    expect(html).not.toMatch(/ (class|id|target|data-\w+)=|<input|href="#/);
    expect(html).toContain('<h1>Uno</h1>');
    expect(html).toContain('<a href="https://example.com">web</a>');
    expect(html).toMatch(/\[x\]\s*hecha/);
    expect(html).toMatch(/\[ \]\s*falta/);
    expect(html).toMatch(/<td style="[^"]*border: 1px solid[^"]*text-align: right/);
    expect(html).toMatch(/<pre style="[^"]*monospace[^"]*"><code[^>]*>let a = 1;/);
    expect(html).toMatch(/border-left: 3px solid[^>]*>\s*<p style="font-weight: bold;?">/);
  });

  it('deja las fórmulas en su código', async () => {
    expect(await paste('Área $a^2$\n\n$$\nb^2\n$$')).toMatch(/Área \$a\^2\$[^]*\$\$b\^2\$\$/);
  });

  it('sigue saneado', async () => {
    expect(await paste('<img src=x onerror="alert(1)"><script>alert(1)</script>')).not.toMatch(
      /script|onerror/,
    );
  });
});

describe('estructura y fuentes del tema', () => {
  it('el documento lleva la estructura y el archivo, solo la suya', async () => {
    const { main } = await build('# Uno');
    expect(main.dataset.design).toBe('suizo');
    const css = fileCss(theme, { title: '', page });
    expect(css).toContain("[data-design='suizo']");
    expect(css).not.toContain("[data-design='imprenta']");
  });

  it('incrusta las fuentes que usa el documento y, si no puede, sigue sin ellas', async () => {
    const fetched = vi.spyOn(globalThis, 'fetch').mockImplementation(() => Promise.resolve(new Response('x')));
    const plain = await build('uno');
    const css = await fontsFor(plain.main, theme);
    expect(css.match(/@font-face/g)).toHaveLength(1);
    expect(css).toContain('url("data:font/woff2;base64,');
    const rich = await build('*uno* `dos`');
    expect((await fontsFor(rich.main, theme)).match(/@font-face/g)).toHaveLength(3);
    fetched.mockRejectedValue(new TypeError('sin conexión'));
    expect(await fontsFor(plain.main, theme)).toBe('');
  });
});

describe('archivo .html', () => {
  it('lleva su CSP antes que el contenido y escapa el título', () => {
    const main = document.createElement('main');
    const title = '</title><script>"&';
    const css = fileCss(theme, { title: '"} </style><script>', page });
    const html = htmlFile({ main, title, locale: 'es', css });
    const parsed = new DOMParser().parseFromString(html, 'text/html');
    expect(parsed.title).toBe(title);
    expect(parsed.querySelector('script')).toBeNull();
    expect(parsed.querySelectorAll('style')).toHaveLength(1);
    const policy = parsed.querySelector('meta[http-equiv]');
    expect(policy?.getAttribute('content')).toContain("default-src 'none'");
    expect(html.indexOf('Content-Security-Policy')).toBeLessThan(html.indexOf('<title>'));
    expect(html).not.toMatch(/<link|@import|url\(/);
  });
});

describe('impresión', () => {
  it('usa el nombre del archivo como título y se retira al volver a la página', async () => {
    document.title = 'Antes';
    Object.defineProperty(document, 'fonts', { value: { ready: Promise.resolve() }, configurable: true });
    const print = vi.spyOn(window, 'print').mockImplementation(() => {
      expect(document.title).toBe('Informe');
      expect(document.querySelector('.print-root main')).not.toBeNull();
    });
    const options = { title: 'Informe', css: '', signal: new AbortController().signal };
    await printContent([document.createElement('main')], options);
    expect(print).toHaveBeenCalledOnce();
    expect(document.querySelector('.print-root')).not.toBeNull();
    window.dispatchEvent(new Event('pointerdown'));
    expect(document.querySelector('.print-root')).toBeNull();
    expect(document.title).toBe('Antes');
  });
});
