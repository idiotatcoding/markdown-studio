import { describe, expect, it } from 'vitest';
import { sanitizers } from './sanitize';

function clean(html: string, profile: keyof typeof sanitizers = 'user'): HTMLElement {
  const root = document.createElement('div');
  root.innerHTML = sanitizers[profile](html);
  return root;
}

describe('contenido del usuario', () => {
  it.each([
    '<script>alert(1)</script>',
    '<iframe src="https://a.com"></iframe>',
    '<object data="a"></object>',
    '<embed src="a">',
    '<style>body{display:none}</style>',
    '<form action="https://a.com"><button>x</button></form>',
    '<svg><script>alert(1)</script></svg>',
    '<math><mtext><table><mglyph><style><img src=x onerror=alert(1)>',
    '<textarea>x</textarea>',
    '<base href="https://a.com">',
    '<meta http-equiv="refresh" content="0">',
    '<link rel="stylesheet" href="https://a.com">',
  ])('elimina %s', (html) => {
    expect(
      clean(html).querySelector(
        'script, iframe, object, embed, style, form, button, svg, math, textarea, base, meta, link, [onerror]',
      ),
    ).toBeNull();
  });

  it('elimina manejadores, style y atributos data ajenos', () => {
    const element = clean(
      '<p onclick="a()" onpointerenter="a()" style="position:fixed" data-x="1" data-line="3" srcset="a">a</p>',
    ).firstElementChild;
    expect(element?.getAttributeNames()).toEqual(['data-line']);
  });

  it.each([
    'javascript:alert(1)',
    ' java\nscript:alert(1)',
    'JAVASCRIPT:alert(1)',
    'vbscript:x',
    'data:text/html,<script>alert(1)</script>',
    'data:image/png;base64,AAAA',
    'blob:https://a.com/x',
    'file:///etc/passwd',
    '//a.com',
    '/ruta',
    'asset:abc',
  ])('no enlaza a %s', (url) => {
    const link = document.createElement('a');
    link.setAttribute('href', url);
    expect(clean(link.outerHTML).querySelector('[href]')).toBeNull();
  });

  it('protege los enlaces permitidos', () => {
    for (const url of ['https://a.com', 'http://a.com', 'mailto:a@b.com', '#ancla']) {
      const link = clean(`<a href="${url}" target="_top" rel="opener">a</a>`).querySelector('a');
      expect(link).toHaveAttribute('href', url);
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
      expect(link).toHaveAttribute('referrerpolicy', 'no-referrer');
      expect(link?.getAttribute('target')).toBe(url.startsWith('http') ? '_blank' : null);
    }
  });

  it('imágenes: solo http, https, data sin SVG y las guardadas', () => {
    const src = (url: string) => clean(`<img src="${url}">`).querySelector('img')?.getAttribute('src');
    for (const url of ['https://a.com/a.svg', 'data:image/png;base64,iVBORw0=']) {
      expect(src(url)).toBe(url);
    }
    for (const url of [
      'data:image/svg+xml;base64,PHN2Zz4=',
      'data:image/png,<svg>',
      'data:text/html;base64,AAAA',
      'javascript:alert(1)',
      'a.png',
    ]) {
      expect(src(url)).toBeNull();
    }
  });

  it('una imagen guardada no llega con `src`, que el navegador pediría al momento', () => {
    const image = clean('<img src="asset:1-a" alt="foto">').querySelector('img');
    expect(image).not.toHaveAttribute('src');
    expect(image).toHaveAttribute('data-asset', '1-a');
    expect(clean('<img src="a.png" data-asset="1-a">').querySelector('[data-asset]')).toBeNull();
  });

  it('no permite suplantar clases ni identificadores de la aplicación', () => {
    const root = clean('<div class="skip-link md-note dialog" id="root"><a name="main">a</a></div>');
    expect(root.firstElementChild).toHaveClass('md-note', { exact: true });
    expect(root.querySelector('#root, [name="main"]')).toBeNull();
  });

  it('solo admite casillas, y las que no son tareas quedan inertes', () => {
    const inputs = clean('<input type="password"><input type="image" src="https://a.com">');
    for (const input of inputs.querySelectorAll('input')) {
      expect(input).toHaveAttribute('type', 'checkbox');
      expect(input).toBeDisabled();
    }
  });
});

describe('contenido generado', () => {
  it('las fórmulas conservan su style, pero no enlaces ni scripts', () => {
    const root = clean(
      '<span style="height:1em" onclick="a()">x</span><a href="https://a.com">y</a><style>*{}</style>',
      'math',
    );
    expect(root.querySelector('span')).toHaveAttribute('style', 'height:1em');
    expect(root.querySelector('a, style, [onclick]')).toBeNull();
  });

  it('los diagramas no pueden traer HTML, scripts ni enlaces peligrosos', () => {
    const root = clean(
      '<svg style="max-width:9px"><style>*{}</style><script>1</script><foreignObject><p>a</p></foreignObject>' +
        '<a href="javascript:alert(1)"><text>b</text></a><a xlink:href="https://a.com"><text>c</text></a></svg>',
      'diagram',
    );
    expect(root.querySelector('svg')).toHaveAttribute('style', 'max-width:9px');
    expect(root.querySelector('style, script, foreignObject, p')).toBeNull();
    expect(root.innerHTML).not.toContain('javascript:');
  });
});
