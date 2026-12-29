import type { ExportFormat } from './exportDocument';

const TYPES = { md: 'text/markdown', zip: 'application/zip', html: 'text/html' } as const;

export const fileOf = (content: Blob | string, name: string, format: keyof typeof TYPES): File =>
  new File([content], `${name}.${format}`, { type: TYPES[format] });

/** En Firefox de escritorio y en páginas sin HTTPS no existen. */
const { canShare } = navigator as { canShare?: Navigator['canShare'] };
const accepts = (data: ShareData): boolean => canShare?.call(navigator, data) ?? false;

/** Un PDF lo crea la impresión del navegador: la aplicación no llega a tenerlo. */
export const isShareable = (format: ExportFormat): boolean =>
  format !== 'pdf' && (format === 'md' ? accepts({ text: 'a' }) : accepts({ files: [fileOf('a', 'a', format)] }));

/** Chrome no comparte archivos `.md`: allí va el texto. */
export async function shareData(file: File): Promise<ShareData> {
  if (accepts({ files: [file] })) return { files: [file] };
  return { title: file.name.replace(/\.md$/, ''), text: await file.text() };
}
