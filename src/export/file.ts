import type { Locale } from '../types';

/** Sin scripts, marcos ni formularios. Las imágenes de internet se cargan desde su dirección. */
const CSP =
  "default-src 'none'; style-src 'unsafe-inline'; img-src data: https: http:; font-src data:; base-uri 'none'; form-action 'none'";

const escapeHtml = (text: string): string =>
  text.replace(/[&<>"]/g, (char) => `&#${char.charCodeAt(0)};`);

/** Archivo autocontenido. `main` ya está saneado; la CSP es una segunda barrera. */
export function htmlFile({
  main,
  title,
  locale,
  css,
}: {
  main: HTMLElement;
  title: string;
  locale: Locale;
  css: string;
}): string {
  return `<!doctype html>
<html lang="${locale}">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${CSP}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta name="generator" content="Markdown Studio">
<title>${escapeHtml(title)}</title>
<style>${css}</style>
</head>
<body>
${main.outerHTML}
</body>
</html>
`;
}
