import { describe, expect, it } from 'vitest';
import { decryptBackup, encryptBackup, isEncrypted } from './encryption';

const text = 'secreto '.repeat(1_200_000); // Más de una parte de 8 MB.
const PASSWORD = 'contraseña larga';

async function open(file: Blob, password = PASSWORD): Promise<string> {
  const result = await decryptBackup(file, password);
  return typeof result === 'string' ? result : result.text();
}

describe('backup con contraseña', () => {
  it('se descifra solo con la misma contraseña y no deja el texto a la vista', async () => {
    const file = await encryptBackup(new Blob([text]), PASSWORD);
    expect(await isEncrypted(file)).toBe(true);
    expect(await isEncrypted(new Blob(['{"type":"markdown-studio-backup"}\n']))).toBe(false);
    expect(await file.text()).not.toContain('secreto');
    expect(await open(file)).toBe(text);
    expect(await open(file, PASSWORD.normalize('NFD'))).toBe(text);
    expect(await open(file, 'otra')).toBe('wrong-password');
    expect(await open(new Blob(['no es']))).toBe('not-a-backup');
  });

  it('detecta un archivo cortado, cambiado o con las partes en otro orden', async () => {
    const file = await encryptBackup(new Blob([text]), PASSWORD);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const start = bytes.indexOf(10) + 1;
    const first = start + 8 * 1024 * 1024 + 16;
    const changed = bytes.with(first + 5, (bytes[first + 5] ?? 0) ^ 1);
    const header = bytes.slice(0, start);
    for (const parts of [
      [bytes.slice(0, first)],
      [changed],
      [header, bytes.slice(first), bytes.slice(start, first)],
      [new TextDecoder().decode(header).replace('600000', '600001'), bytes.slice(start)],
    ]) {
      expect(await open(new Blob(parts))).toBe('wrong-password');
    }
  });
});
