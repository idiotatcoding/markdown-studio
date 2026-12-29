import createDOMPurify, { type Config, type DOMPurify } from 'dompurify';

/** Prefijo de los `id` del documento, para que no choquen con los de la aplicación. */
export const ID_PREFIX = 'user-content-';
/** Imagen guardada en el dispositivo: `![](asset:<id>)`. */
const ASSET_URL = /^asset:([\w-]+)$/;

const LINK = /^(?:https?:|mailto:)/i;
const IMAGE = /^https?:/i;
const DATA_IMAGE = /^data:image\/(?:png|gif|jpeg|jpg|webp|avif);base64,[a-z\d+/]+={0,2}$/i;
const FORBIDDEN = ['script', 'iframe', 'object', 'embed', 'style', 'form'];

/** Deja pasar un destino solo si su esquema está permitido. Una URL relativa no lo está. */
function checkUrls(node: Element): void {
  const isImage = /^(img|image)$/i.test(node.tagName);
  for (const name of ['href', 'xlink:href', 'src']) {
    const url = node.getAttribute(name)?.trim();
    if (url === undefined) continue;
    const allowed = isImage
      ? IMAGE.test(url) || DATA_IMAGE.test(url) || ASSET_URL.test(url)
      : url.startsWith('#') || LINK.test(url);
    if (!allowed) node.removeAttribute(name);
  }
  if (isImage) {
    node.setAttribute('referrerpolicy', 'no-referrer');
    // Con `asset:` en `src`, el navegador puede pedirla antes de que la vista previa la sustituya.
    const asset = ASSET_URL.exec(node.getAttribute('src')?.trim() ?? '')?.[1];
    if (asset) {
      node.removeAttribute('src');
      node.setAttribute('data-asset', asset);
    }
  }
  if (node.tagName.toLowerCase() === 'a') {
    node.setAttribute('rel', 'noopener noreferrer');
    node.setAttribute('referrerpolicy', 'no-referrer');
    // Abrir en la misma pestaña cerraría el editor.
    if (/^https?:/i.test(node.getAttribute('href') ?? '')) node.setAttribute('target', '_blank');
  }
}

/** El documento solo puede usar clases del renderizador, no las de la interfaz. */
function checkClasses(node: Element): void {
  if (!node.hasAttribute('class')) return;
  const allowed = [...node.classList].filter((name) => /^(md-[a-z-]+|language-.+)$/.test(name));
  if (allowed.length > 0) node.setAttribute('class', allowed.join(' '));
  else node.removeAttribute('class');
}

/** La única entrada posible es una casilla; las que no son tareas quedan inertes. */
function checkInput(node: Element): void {
  if (node.tagName !== 'INPUT') return;
  const isTask = node.classList.contains('md-task') && node.hasAttribute('data-line');
  node.setAttribute('type', 'checkbox');
  if (isTask) return;
  node.setAttribute('disabled', '');
  node.setAttribute('aria-hidden', 'true');
}

function purifier(...checks: ((node: Element) => void)[]): DOMPurify {
  const instance = createDOMPurify(window);
  instance.addHook('afterSanitizeAttributes', (node) => {
    checks.forEach((check) => {
      check(node);
    });
  });
  return instance;
}

const userPurifier = purifier(checkClasses, checkInput, checkUrls);
const generatedPurifier = purifier(checkUrls);

const USER: Config = {
  ALLOWED_TAGS: (
    'a abbr b bdi bdo blockquote br caption cite code col colgroup dd del details dfn div dl dt em ' +
    'figcaption figure h1 h2 h3 h4 h5 h6 hr i img input ins kbd li mark ol p pre q rp rt ruby s ' +
    'samp section small span strong sub summary sup table tbody td tfoot th thead time tr u ul var wbr'
  ).split(' '),
  ALLOWED_ATTR: (
    'align alt checked cite class colspan data-line datetime dir height href id lang open reversed ' +
    'rowspan scope span src start title type width'
  ).split(' '),
  FORBID_TAGS: FORBIDDEN,
  FORBID_ATTR: ['style'],
  // El filtro de serie más `asset:`. Se aplica a todos los atributos; checkUrls limita los enlaces.
  ALLOWED_URI_REGEXP: /^(?:(?:https?|mailto|asset):|[^a-z]|[a-z+.-]+(?:[^a-z+.\-:]|$))/i,
  ALLOW_DATA_ATTR: false,
  SANITIZE_NAMED_PROPS: true,
};

/** KaTeX coloca cada símbolo con `style`. */
const MATH: Config = {
  USE_PROFILES: { html: true, mathMl: true, svg: true },
  ADD_TAGS: ['semantics', 'annotation'],
  ADD_ATTR: ['encoding'],
  FORBID_TAGS: [...FORBIDDEN, 'a', 'img', 'image', 'input', 'button', 'audio', 'video'],
  ALLOW_DATA_ATTR: false,
};

/** Mermaid define sus colores con `style`. El nombre accesible lo pone el contenedor. */
const DIAGRAM: Config = {
  USE_PROFILES: { svg: true, svgFilters: true },
  FORBID_TAGS: [...FORBIDDEN, 'foreignObject'],
  FORBID_ATTR: ['role', 'aria-roledescription'],
  ALLOW_DATA_ATTR: false,
};

export const sanitizers = {
  user: (html: string) => userPurifier.sanitize(html, USER),
  math: (html: string) => generatedPurifier.sanitize(html, MATH),
  diagram: (html: string) => generatedPurifier.sanitize(html, DIAGRAM),
};
export type SafeProfile = keyof typeof sanitizers;

const nodes = (purifier: DOMPurify, html: string, config: Config): DocumentFragment =>
  purifier.sanitize(html, { ...config, RETURN_DOM_FRAGMENT: true }) ??
  document.createDocumentFragment();

/** Lo mismo en nodos, para transformar el resultado sin volver a interpretarlo como HTML. */
export const nodeSanitizers: Record<SafeProfile, (html: string) => DocumentFragment> = {
  user: (html) => nodes(userPurifier, html, USER),
  math: (html) => nodes(generatedPurifier, html, MATH),
  diagram: (html) => nodes(generatedPurifier, html, DIAGRAM),
};
