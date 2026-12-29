/** Nombre válido en cualquier sistema de archivos, sin extensión. */
export function safeFileName(name: string): string {
  const valid = name.replace(/[\\/:*?"<>|\p{Cc}]+/gu, '-').replace(/[\p{Cf}\p{Cs}]/gu, '');
  // Por caracteres completos: cortar uno por la mitad lo estropearía.
  const clean = Array.from(valid)
    .slice(0, 120)
    .join('')
    .replace(/^[.\s]+|[.\s]+$/g, '');
  // Windows reserva estos nombres, también con extensión.
  return /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(clean) ? `_${clean}` : clean || 'markdown-studio';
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

export function downloadJson(value: unknown, name: string): void {
  const text = JSON.stringify(value, null, 2);
  downloadBlob(new Blob([text], { type: 'application/json' }), `${safeFileName(name)}.json`);
}

export function downloadMarkdown(text: string, name: string): void {
  downloadBlob(new Blob([text], { type: 'text/markdown' }), `${safeFileName(name)}.md`);
}
