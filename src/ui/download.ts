/** Nombre válido en cualquier sistema de archivos. */
export function safeFileName(name: string): string {
  const clean = name
    // eslint-disable-next-line no-control-regex
    .replace(/[\\/:*?"<>|\u0000-\u001f\u007f]+/g, '-')
    .replace(/^[.\s]+|[.\s]+$/g, '')
    .slice(0, 120);
  return clean || 'markdown-studio';
}

export function downloadBlob(data: Blob, name: string): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(data);
  link.download = name;
  link.click();
  // Liberarla enseguida cancela la descarga en algunos navegadores.
  setTimeout(() => {
    URL.revokeObjectURL(link.href);
  }, 60_000);
}

export function downloadMarkdown(text: string, name: string): void {
  downloadBlob(new Blob([text], { type: 'text/markdown' }), `${safeFileName(name)}.md`);
}
