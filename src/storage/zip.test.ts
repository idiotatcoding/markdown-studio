import { describe, expect, it } from 'vitest';
import { createZip, readZip } from './zip';

const modified = Date.UTC(2026, 11, 29, 12);
const image = new Uint8Array(70_000).map((_, n) => (n * 7) % 256);

const sample = () =>
  createZip([
    { name: 'año/nota.md', modified, content: 'hola '.repeat(1000) },
    { name: 'foto.png', modified, content: new Blob([image]) },
    { name: 'vacía.md', modified, content: '' },
  ]);

describe('ZIP', () => {
  it('se lee lo mismo que se escribe', async () => {
    const zip = await sample();
    expect(zip.size).toBeLessThan(image.length + 1000);
    const entries = await readZip(zip);
    expect(entries.map(({ name, size }) => [name, size])).toEqual([
      ['año/nota.md', 5000],
      ['foto.png', image.length],
      ['vacía.md', 0],
    ]);
    const [note, photo, empty] = await Promise.all(entries.map(({ read }) => read()));
    expect(new TextDecoder().decode(note)).toBe('hola '.repeat(1000));
    expect(photo).toEqual(image);
    expect(empty).toHaveLength(0);
  });

  it('detecta un archivo dañado o que no es un ZIP', async () => {
    await expect(readZip(new Blob(['no']))).rejects.toThrow();
    const bytes = new Uint8Array(await (await sample()).arrayBuffer());
    const at = bytes.length - 3000;
    const [, photo] = await readZip(new Blob([bytes.with(at, (bytes[at] ?? 0) ^ 1)]));
    await expect(photo?.read()).rejects.toThrow();
  });
});
