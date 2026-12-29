import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Drive } from './drive';
import type { SyncError } from './remote';

type Reply = Response | Error;

let requests: { url: URL; init: RequestInit }[];
let replies: Reply[];
const delays: number[] = [];

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const denied = (reason: string) => json({ error: { errors: [{ reason }] } }, 403);

beforeEach(() => {
  requests = [];
  replies = [];
  delays.length = 0;
  vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
    requests.push({ url: new URL(url), init });
    const reply = replies.shift() ?? json({}, 500);
    return reply instanceof Error ? Promise.reject(reply) : Promise.resolve(reply);
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const abort = new AbortController();
const create = (signal = abort.signal) =>
  new Drive({
    token: 'secreto',
    signal,
    delay: (ms) => {
      delays.push(ms);
      return Promise.resolve();
    },
  });

const kindOf = (work: Promise<unknown>) =>
  work.then(
    () => 'ok',
    (error: unknown) => (error as SyncError).kind,
  );

describe('Drive', () => {
  it('recorre todas las páginas de la carpeta', async () => {
    replies = [
      json({ files: [{ id: '1', name: 'a.md' }], nextPageToken: 'p2' }),
      json({ files: [{ id: '2', name: 'b.md', sha256Checksum: 'AB' }] }),
    ];
    const files = await create().remote("car'peta").list();
    expect(files.map(({ id }) => id)).toEqual(['1', '2']);
    expect(files[1]?.sha256).toBe('ab');
    expect(requests[0]?.url.searchParams.get('q')).toBe("'car\\'peta' in parents and trashed = false");
    expect(requests[1]?.url.searchParams.get('pageToken')).toBe('p2');
    expect(requests[0]?.init.headers).toMatchObject({ Authorization: 'Bearer secreto' });
  });

  it('una lista incompleta es un fallo, no una lista más corta', async () => {
    replies = [json({ files: [], incompleteSearch: true })];
    expect(await kindOf(create().remote('c').list())).toBe('network');
    replies = [json({ files: [], nextPageToken: 'p2' }), json({}, 404)];
    expect(await kindOf(create().remote('c').list())).toBe('missing');
  });

  it('reintenta con esperas crecientes lo que Google pide reintentar', async () => {
    replies = [
      json({}, 429),
      denied('userRateLimitExceeded'),
      json({}, 503),
      new TypeError('red'),
      json({ user: { permissionId: 'yo' } }),
    ];
    expect(await create().account()).toBe('yo');
    expect(delays).toHaveLength(4);
    delays.forEach((ms, index) => {
      expect(ms).toBeGreaterThanOrEqual(1000 * 2 ** index);
      expect(ms).toBeLessThanOrEqual(1000 * 2 ** index + 1000);
    });
    expect(await kindOf(create().account())).toBe('network');
  });

  it.each([
    ['token', json({}, 401)],
    ['quota', denied('storageQuotaExceeded')],
    ['denied', denied('accessNotConfigured')],
    ['unexpected', json({}, 400)],
  ])('distingue el fallo %s sin reintentar', async (kind, reply) => {
    replies = [reply];
    expect(await kindOf(create().account())).toBe(kind);
    expect(requests).toHaveLength(1);
  });

  it('se puede cancelar', async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(create(controller.signal).account()).rejects.toThrow(/abort/i);
    expect(requests).toEqual([]);
  });

  it('crea con un id pedido antes: si se repite, no quedan dos archivos', async () => {
    const file = { id: 'nuevo', name: 'a.md', description: '{}' };
    replies = [json({ ids: ['nuevo'] }), json({}, 500), json({}, 409), json(file)];
    expect(await create().remote('c').create('a.md', '{}', 'hola')).toMatchObject({ id: 'nuevo' });
    const [, first, second] = requests;
    expect(first?.url.searchParams.get('uploadType')).toBe('multipart');
    const bodies = await Promise.all(
      [first, second].map((request) => (request?.init.body as Blob).text()),
    );
    expect(bodies[0]).toBe(bodies[1]);
    expect(bodies[0]).toContain('"id":"nuevo"');
    expect(bodies[0]).toContain('\r\n\r\nhola\r\n--markdown-studio-');
  });

  it('no da por buena una descripción recortada', async () => {
    replies = [json({ id: '1', name: 'a.md', description: '{"re' })];
    expect(await kindOf(create().remote('c').update('1', '{"revision":1}', 'x'))).toBe('unexpected');
  });

  it('los textos grandes se suben en dos pasos, solo a Google', async () => {
    const big = 'x'.repeat(5_000_000);
    const session = 'https://www.googleapis.com/upload/drive/v3/files?upload_id=1';
    replies = [
      new Response('', { headers: { Location: session } }),
      json({ id: '1', name: 'a.md', description: 'd' }),
    ];
    await create().remote('c').update('1', 'd', big);
    expect(requests.map(({ init }) => init.method)).toEqual(['PATCH', 'PUT']);
    replies = [new Response('', { headers: { Location: 'https://example.com/' } })];
    expect(await kindOf(create().remote('c').update('1', 'd', big))).toBe('unexpected');
  });

  it('una imagen se sube con su tipo y se descarga tal cual', async () => {
    const bytes = new Uint8Array([0x89, 0, 255, 13, 10]);
    replies = [
      json({ ids: ['i'] }),
      json({ id: 'i', name: 'i.png', description: '{}' }),
      new Response(bytes),
    ];
    const remote = create().remote('c');
    await remote.create('i.png', '{}', new Blob([bytes], { type: 'image/png' }));
    const body = new Uint8Array(await (requests[1]?.init.body as Blob).arrayBuffer());
    const text = new TextDecoder('latin1').decode(body);
    expect(text).toContain('"mimeType":"image/png"');
    expect(text).toContain('Content-Type: image/png\r\n\r\n\x89'.replace('\x89', '\u2030'));
    expect(new Uint8Array(await remote.downloadBytes('i', 5))).toEqual(bytes);
  });

  it('usa la carpeta conocida, la más antigua con ese nombre o una nueva', async () => {
    replies = [json({ id: 'conocida' })];
    expect(await create().folder('notas', 'conocida')).toBe('conocida');
    replies = [json({ id: 'conocida', trashed: true }), json({ files: [{ id: 'vieja' }] })];
    expect(await create().folder('notas', 'conocida')).toBe('vieja');
    // Otro dispositivo la creó a la vez.
    replies = [
      json({ files: [] }),
      json({ id: 'mía' }),
      json({ files: [{ id: 'suya' }, { id: 'mía' }] }),
    ];
    expect(await create().folder('notas', undefined)).toBe('suya');
  });
});
