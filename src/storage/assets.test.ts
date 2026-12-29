import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openDatabase } from './database';

const image = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' });

describe('imágenes guardadas', () => {
  beforeEach(() => {
    vi.resetModules();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('guarda los bytes si el navegador no admite Blob, como Safari en privado', async () => {
    // eslint-disable-next-line @typescript-eslint/unbound-method -- se llama con `call`.
    const put = IDBObjectStore.prototype.put;
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, value, key) {
      if ((value as { value?: unknown }).value instanceof Blob) {
        throw new DOMException('Error preparing Blob/File data', 'UnknownError');
      }
      return put.call(this, value, key);
    });
    const { getAsset, saveAsset } = await import('./assets');
    const id = await saveAsset(image, 'foto.png');
    const stored = await (await openDatabase()).get('assets', id);
    expect(stored?.data).not.toBeInstanceOf(Blob);
    expect(new Uint8Array(stored?.data as ArrayBuffer)).toEqual(new Uint8Array([1, 2, 3]));
    const asset = await getAsset(id);
    expect(asset).toMatchObject({ nombre: 'foto.png', mimeType: 'image/png', size: 3 });
  });

  it('la prueba no deja nada en la base de datos', async () => {
    const { saveAsset } = await import('./assets');
    await saveAsset(image, 'foto.png');
    expect(await (await openDatabase()).get('meta', 'blob-test')).toBeUndefined();
  });
});
