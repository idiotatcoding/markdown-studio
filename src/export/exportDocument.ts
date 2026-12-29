import { studioDictionaries } from '../i18n/studio';
import { downloadBlob, downloadMarkdown, safeFileName } from '../ui/download';
import { buildContent, type ExportedContent, type ExportJob } from './blocks';
import { htmlFile } from './file';
import { markdownZip } from './markdownZip';
import { printContent } from './print';
import { fontsFor } from './fonts';
import { fileCss, printCss } from './styles';

export type ExportFormat = 'md' | 'zip' | 'html' | 'pdf';

/** Nombre sin extensión. Se descarta la que se haya escrito, para no acabar en `nota.md.html`. */
export const baseName = (name: string): string =>
  safeFileName(name.trim().replace(/\.(md|markdown|zip|html?|pdf)$/i, ''));

type Options = Omit<ExportJob, 'target'> & { name: string; format: ExportFormat };

/** Devuelve lo que no ha podido ir dentro, o null con Markdown, que va siempre tal cual. */
export async function exportDocument({
  name,
  format,
  ...job
}: Options): Promise<Omit<ExportedContent, 'main'> | null> {
  const title = baseName(name);
  if (format === 'md') {
    downloadMarkdown(job.markdown, title);
    return null;
  }
  if (format === 'zip') {
    const doc = { nombre: title, carpeta: '', contenido: job.markdown, modificado: Date.now() };
    const { file, missingImages } = await markdownZip([doc]);
    downloadBlob(file, `${title}.zip`);
    return { remoteImages: 0, missingImages };
  }
  const { page } = studioDictionaries[job.locale];
  const target = format === 'pdf' ? 'print' : 'html';
  const { main, ...images } = await buildContent({ ...job, target });
  if (target === 'print') {
    await printContent(main, { title, css: printCss(job.theme, { title, page }), signal: job.signal });
  } else {
    const fonts = await fontsFor(main, job.theme);
    const css = fileCss(job.theme, { title, page }, fonts);
    const text = htmlFile({ main, title, locale: job.locale, css });
    downloadBlob(new Blob([text], { type: 'text/html' }), `${title}.html`);
  }
  return images;
}
