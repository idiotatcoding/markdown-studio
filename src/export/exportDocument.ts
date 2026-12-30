import { classroomDictionaries } from '../i18n/classroom';
import { studioDictionaries } from '../i18n/studio';
import { downloadBlob, safeFileName } from '../ui/download';
import { buildContent, type ExportedContent, type ExportJob } from './blocks';
import { htmlFile } from './file';
import { markdownZip } from './markdownZip';
import frontCss from './frontPages.css?inline';
import { numberPages, printsNumbers } from './pageNumbers';
import { frontPages, type PdfOptions } from './frontPages';
import { printContent } from './print';
import { fontsFor } from './fonts';
import { fileOf } from './share';
import { fileCss, printCss } from './styles';

export type ExportFormat = 'md' | 'zip' | 'html' | 'pdf';

/** Nombre sin extensión. Se descarta la que se haya escrito, para no acabar en `nota.md.html`. */
export const baseName = (name: string): string =>
  safeFileName(name.trim().replace(/\.(md|markdown|zip|html?|pdf)$/i, ''));

type Options = Omit<ExportJob, 'target'> & {
  name: string;
  format: ExportFormat;
  /** Solo para el PDF. */
  pdf: PdfOptions;
};

type Images = Omit<ExportedContent, 'main' | 'questions'>;

/** El archivo, sin descargarlo, y lo que no ha podido ir dentro. */
export async function createFile({
  name,
  format,
  ...job
}: Omit<Options, 'pdf'> & { format: Exclude<ExportFormat, 'pdf'> }): Promise<{ file: File } & Images> {
  const title = baseName(name);
  if (format === 'md') {
    return { file: fileOf(job.markdown, title, format), remoteImages: 0, missingImages: 0 };
  }
  if (format === 'zip') {
    const doc = { nombre: title, carpeta: '', contenido: job.markdown, modificado: Date.now() };
    const { file, missingImages } = await markdownZip([doc]);
    return { file: fileOf(file, title, format), remoteImages: 0, missingImages };
  }
  const { page } = studioDictionaries[job.locale];
  const { main, ...images } = await buildContent({ ...job, target: 'html' });
  const css = fileCss(job.theme, { title, page }, await fontsFor(main, job.theme));
  const text = htmlFile({ main, title, locale: job.locale, css });
  return { file: fileOf(text, title, format), ...images };
}

export async function exportDocument({ format, pdf, ...options }: Options): Promise<Images> {
  if (format !== 'pdf') {
    const { file, ...images } = await createFile({ ...options, format });
    options.signal.throwIfAborted(); // Se puede haber cancelado en el último paso.
    downloadBlob(file, file.name);
    return images;
  }
  const { name, ...job } = options;
  const title = baseName(name);
  const { page } = studioDictionaries[job.locale];
  const { main, ...images } = await buildContent({ ...job, target: 'print' });
  const front = frontPages(main, pdf, classroomDictionaries[job.locale]);
  const header = pdf.cover?.title || title;
  await printContent([...front, main], {
    title,
    css: printCss(job.theme, { title: header, page }, pdf) + frontCss,
    signal: job.signal,
    onReady: (root) => {
      if (pdf.toc && pdf.numbers && printsNumbers()) numberPages(root, job.theme);
    },
  });
  return images;
}
