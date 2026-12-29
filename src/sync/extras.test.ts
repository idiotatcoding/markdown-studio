import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createDevice, type Device, FakeDrive } from '../test/devices';
import type { DocumentTheme } from '../types';

const DAY = 24 * 60 * 60 * 1000;

let drive: FakeDrive;
let a: Device;
let b: Device;

/** `fake-indexeddb` no guarda `Blob`: se comporta como Safari en privado, que guarda los bytes. */
function refuseBlobs(): void {
  // eslint-disable-next-line @typescript-eslint/unbound-method -- se llama con `call`.
  const put = IDBObjectStore.prototype.put;
  vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (
    this: IDBObjectStore,
    value: { value?: unknown },
    key,
  ) {
    if (value.value instanceof Blob) throw new DOMException('Sin Blob', 'UnknownError');
    return put.call(this, value, key);
  });
}

beforeEach(async () => {
  refuseBlobs();
  drive = new FakeDrive();
  a = await createDevice(drive);
  b = await createDevice(drive);
});

describe('imágenes', () => {
  it('llegan con el documento que las usa y no se vuelven a subir ni a descargar', async () => {
    const { id, image } = await a.createWithImage('\u0000ÿ bytes', 'image/jpeg');
    expect(await a.pending()).toEqual([`pending:asset:${image}`, `pending:doc:${id}`]);
    await a.sync();
    expect(drive.names()).toEqual([`${id}.md`, `${image}.jpg`].sort());
    expect(await a.pending()).toEqual([]);

    expect((await b.sync()).images).toEqual([image]);
    expect(await b.image(image)).toEqual(await a.image(image));
    expect(await b.pending()).toEqual([]);

    drive.log = [];
    await a.sync();
    await b.sync();
    expect(drive.log).toEqual(['list', 'list']);
  });

  it('una que no usa ningún documento no se sube', async () => {
    const { id } = await a.createWithImage('png');
    await a.edit(id, 'sin imagen');
    await a.sync();
    expect(drive.names()).toEqual([`${id}.md`]);
  });

  it('si una falla, lo demás se sincroniza y se vuelve a intentar', async () => {
    const { id, image } = await a.createWithImage('png');
    drive.before = (operation, name) => {
      if (operation === 'create' && name === `${image}.png`) throw new Error('fallo');
    };
    expect((await a.sync()).failed).toBe(1);
    expect(drive.names()).toEqual([`${id}.md`]);
    drive.before = () => undefined;
    expect((await a.sync()).failed).toBe(0);
    expect(drive.names()).toContain(`${image}.png`);
  });

  it('si alguien cambia el archivo en Drive, no se acepta y se sube la buena', async () => {
    const { image } = await a.createWithImage('buena');
    await a.sync();
    const file = [...drive.files.values()].find(({ name }) => name === `${image}.png`);
    await drive.write(file?.id ?? '', file?.description ?? '', 'otra cosa');
    await b.sync();
    expect(await b.image(image)).toBeNull();
    await a.sync();
    await b.sync();
    expect(await b.image(image)).toMatchObject({ data: 'buena' });
  });

  it('se retira de Drive tras 30 días sin uso, y vuelve si algún documento la usa', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      const { id, image } = await a.createWithImage('png');
      await a.sync();
      await b.sync();
      const { contenido } = await a.get(id);
      await a.edit(id, 'sin imagen');
      await a.sync();
      vi.setSystemTime(Date.now() + 29 * DAY);
      await a.sync();
      expect(drive.names()).toContain(`${image}.png`);
      vi.setSystemTime(Date.now() + 2 * DAY);
      await a.sync();
      expect(drive.names()).not.toContain(`${image}.png`);

      // El otro dispositivo aún la tiene, porque una versión anterior la usa.
      await b.sync();
      await b.edit(id, contenido);
      await b.sync();
      expect(drive.names()).toContain(`${image}.png`);
    } finally {
      vi.useRealTimers();
    }
  });

  it('con un conflicto sin resolver no se retira nada', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      const { id, image } = await a.createWithImage('png');
      await a.sync();
      await b.sync();
      await a.edit(id, 'de a');
      await b.edit(id, 'de b');
      await a.sync();
      await b.sync();
      expect(await b.conflicts()).toHaveLength(1);
      vi.setSystemTime(Date.now() + 40 * DAY);
      await b.sync();
      await b.sync();
      expect(drive.names()).toContain(`${image}.png`);
    } finally {
      vi.useRealTimers();
    }
  });
});

const theme = (nombre: string, text = '#111111'): DocumentTheme => ({
  id: 'tema',
  nombre,
  headingStyle: 'plain',
  colors: {
    background: '#ffffff',
    text,
    heading: '#111111',
    link: '#0000ff',
    accent: '#0000ff',
    codeBackground: '#eeeeee',
    codeText: '#111111',
    quoteBorder: '#cccccc',
    tableBorder: '#cccccc',
  },
  typography: {
    bodyFont: 'Georgia, serif',
    headingFont: 'Georgia, serif',
    codeFont: 'monospace',
    fontSize: 16,
    lineHeight: 1.6,
    maxWidth: 760,
  },
});

describe('temas propios', () => {
  async function shared() {
    await a.putTheme(theme('Mío'));
    await a.sync();
    await b.sync();
  }

  it('llegan a otro dispositivo, con sus cambios, y no se repite nada', async () => {
    await shared();
    expect(drive.names()).toEqual(['tema.theme.json']);
    expect(await b.theme('tema')).toEqual(theme('Mío'));
    await b.putTheme(theme('Mío', '#222222'));
    expect(await b.pending()).toEqual(['pending:theme:tema']);
    await b.sync();
    await a.sync();
    expect(await a.theme('tema')).toEqual(theme('Mío', '#222222'));
    expect(await a.pending()).toEqual([]);
    expect(await b.pending()).toEqual([]);
    drive.log = [];
    await a.sync();
    await b.sync();
    expect(drive.log).toEqual(['list', 'list']);
  });

  it('un tema borrado se borra en los demás y no vuelve', async () => {
    await shared();
    await a.deleteTheme('tema');
    await a.sync();
    await b.sync();
    await a.sync();
    expect([await a.themes(), await b.themes()]).toEqual([[], []]);
  });

  it('editarlo en un dispositivo gana a borrarlo en otro, en cualquier orden', async () => {
    await shared();
    await a.deleteTheme('tema');
    await b.putTheme(theme('Editado'));
    await a.sync();
    await b.sync();
    await a.sync();
    expect([await a.themes(), await b.themes()]).toEqual([['Editado'], ['Editado']]);

    await a.putTheme(theme('Otra vez'));
    await b.deleteTheme('tema');
    await a.sync();
    await b.sync();
    expect(await b.themes()).toEqual(['Otra vez']);
  });

  it('si cambia en los dos, se conservan los dos', async () => {
    await shared();
    await a.putTheme(theme('De a', '#aaaaaa'));
    await b.putTheme(theme('De b', '#bbbbbb'));
    await a.sync();
    await b.sync();
    await a.sync();
    expect(await a.themes()).toEqual(['De a', 'De b (copia)']);
    expect(await b.themes()).toEqual(['De a', 'De b (copia)']);
    expect(await b.theme('tema')).toMatchObject({ nombre: 'De a' });
  });

  it('dos archivos del mismo tema acaban en uno sin perder ninguno', async () => {
    await a.putTheme(theme('De a', '#aaaaaa'));
    await b.putTheme(theme('De b', '#bbbbbb'));
    // Los dos leen la lista antes de que el otro suba el suyo.
    drive.before = async (operation, name) => {
      if (operation !== 'create' || name !== 'tema.theme.json') return;
      drive.before = () => undefined;
      await b.sync({ passes: 1 });
    };
    await a.sync();
    await b.sync();
    await a.sync();
    await b.sync();
    expect(await a.themes()).toEqual(await b.themes());
    expect(await a.themes()).toHaveLength(2);
    expect(drive.names()).toHaveLength(2);
  });

  it('si la respuesta de una subida se pierde, no aparece una copia', async () => {
    await shared();
    await a.putTheme(theme('Dos'));
    const { update } = drive.remote;
    drive.remote.update = async (...args) => {
      await update(...args);
      throw new Error('sin respuesta');
    };
    expect((await a.sync()).failed).toBe(1);
    drive.remote.update = update;
    await a.putTheme(theme('Tres'));
    await a.sync();
    await b.sync();
    expect([await a.themes(), await b.themes()]).toEqual([['Tres'], ['Tres']]);
  });

  it('un archivo estropeado en Drive se vuelve a escribir y no se aplica en otro dispositivo', async () => {
    await shared();
    const [file] = drive.files.values();
    await drive.write(file?.id ?? '', 'nota de la persona', '{"type": "otra cosa"}');
    await b.sync();
    expect(await b.theme('tema')).toEqual(theme('Mío'));
    await a.sync();
    expect([await a.themes(), await b.themes()]).toEqual([['Mío'], ['Mío']]);
    const c = await createDevice(drive);
    await c.sync();
    expect(await c.themes()).toEqual(['Mío']);
  });

  it('con otra carpeta se vuelve a empezar sin borrar ni duplicar', async () => {
    await shared();
    await a.relink('otra');
    await a.relink('la misma');
    await a.sync();
    expect(await a.themes()).toEqual(['Mío']);
    expect(drive.names()).toEqual(['tema.theme.json']);
  });
});
