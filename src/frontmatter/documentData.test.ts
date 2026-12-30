import { describe, expect, it } from 'vitest';
import { readDocumentData, writeDocumentData } from './documentData';

const data = { etiquetas: ['trabajo', 'plan: 2027'], favorito: true };

describe('etiquetas y favorito en las propiedades', () => {
  it('se escriben en un documento sin propiedades y se vuelven a leer', () => {
    const text = writeDocumentData('# Hola\n', data);
    expect(text).toBe('---\ntags: [trabajo, "plan: 2027"]\nfavorite: true\n---\n\n# Hola\n');
    expect(readDocumentData(text)).toEqual(data);
    // Exportar lo importado no repite nada.
    expect(writeDocumentData(text, readDocumentData(text))).toBe(text);
  });

  it('respetan las propiedades y las etiquetas que ya estaban', () => {
    const text = '---\ntitle: Uno # nota\ntags:\n  - antes\n---\nTexto';
    expect(writeDocumentData(text, { etiquetas: ['Antes', 'nueva'], favorito: false })).toBe(
      '---\ntitle: Uno # nota\ntags:\n  - antes\n  - nueva\n---\nTexto',
    );
    expect(writeDocumentData(text, { etiquetas: [], favorito: false })).toBe(text);
  });

  it('un favorito que ya no lo es deja de estar marcado', () => {
    const text = '---\nfavorite: true\n---\nTexto';
    expect(writeDocumentData(text, { etiquetas: [], favorito: false })).toBe(
      '---\nfavorite: false\n---\nTexto',
    );
  });

  it('no tocan un documento sin datos ni unas propiedades que no se pueden leer', () => {
    expect(writeDocumentData('Texto', { etiquetas: [], favorito: false })).toBe('Texto');
    const broken = '---\ntitle: [\n---\nTexto';
    expect(writeDocumentData(broken, data)).toBe(broken);
    expect(readDocumentData(broken)).toEqual({ etiquetas: [], favorito: false });
  });

  it('admite unas propiedades vacías y las etiquetas separadas por comas', () => {
    expect(writeDocumentData('---\n---\nTexto', { etiquetas: ['a'], favorito: false })).toBe(
      '---\ntags: [a]\n---\nTexto',
    );
    expect(readDocumentData('---\ntags: uno, dos\n---\n').etiquetas).toEqual(['uno', 'dos']);
    expect(readDocumentData('---\ntags: [uno, "#dos", 3]\n---\n').etiquetas).toEqual(['uno', 'dos', '3']);
  });
});
