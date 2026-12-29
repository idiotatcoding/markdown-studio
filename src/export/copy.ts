import { DEFAULT_THEME } from '../documents/model';
import { session } from '../documents/session';
import { getDraftText } from '../state/draft';
import { getPreferences } from '../state/preferences';
import { customThemes } from '../themes/library';

/** El documento abierto, en HTML para pegar. */
async function build(markdown: string): Promise<{ html: Blob; missingImages: number }> {
  const [{ buildContent }, { resolveTheme }] = await Promise.all([
    import('./blocks'),
    import('../themes/presets'),
  ]);
  const { main, missingImages } = await buildContent({
    markdown,
    locale: getPreferences().locale,
    theme: resolveTheme(session.get().doc?.temaId ?? DEFAULT_THEME, customThemes.get() ?? []),
    target: 'paste',
    signal: new AbortController().signal,
    onProgress: () => undefined,
  });
  return { html: new Blob([main.innerHTML], { type: 'text/html' }), missingImages };
}

/**
 * Copia el documento con formato y, para los editores de texto, en Markdown. Hay que llamarla dentro
 * del clic: Safari no deja escribir en el portapapeles después, pero sí esperar al contenido.
 * Devuelve cuántas imágenes faltan.
 */
export async function copyFormatted(): Promise<number> {
  const markdown = getDraftText();
  const content = build(markdown);
  await navigator.clipboard.write([
    new ClipboardItem({
      'text/html': content.then(({ html }) => html),
      'text/plain': new Blob([markdown], { type: 'text/plain' }),
    }),
  ]);
  return (await content).missingImages;
}
