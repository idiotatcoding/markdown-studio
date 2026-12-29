import type { SyncFailure } from '../types';
import { SyncError } from './remote';
import type { Content, Remote, RemoteFile } from './remote';

const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
const FOLDER = 'application/vnd.google-apps.folder';
const FILE_FIELDS = 'id,name,description,sha256Checksum,createdTime,trashed';

const REQUEST_TIMEOUT = 60_000;
/** Con una conexión lenta, 5 MB no llegan en ese tiempo: se añade el que tardarían a 50 KB/s. */
const BYTES_PER_MS = 50;
const MAX_ATTEMPTS = 5;
const BASE_DELAY = 1000;
/** Por encima, Drive exige una subida en dos pasos. El límite real es de 5 MB. */
const MULTIPART_LIMIT = 4_500_000;

interface DriveFile {
  id: string;
  name?: string;
  description?: string;
  sha256Checksum?: string;
  createdTime?: string;
  trashed?: boolean;
}

interface Options {
  token: string;
  signal: AbortSignal;
  /** Solo para las pruebas. */
  delay?: (ms: number, signal: AbortSignal) => Promise<void>;
}

const wait = (ms: number, signal: AbortSignal): Promise<void> =>
  new Promise((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer);
      reject(signal.reason as Error);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort);
      resolve();
    }, ms);
    signal.addEventListener('abort', abort, { once: true });
  });

const quote = (text: string) => `'${text.replace(/[\\']/g, '\\$&')}'`;

/** Motivo del fallo, o `retry` si Google pide esperar y repetir. */
async function classify(response: Response): Promise<SyncFailure | 'token' | 'missing' | 'retry'> {
  const { status } = response;
  if (status === 401) return 'token';
  if (status === 404) return 'missing';
  if (status === 429 || status >= 500) return 'retry';
  if (status !== 403) return 'unexpected';
  const body = (await response.json().catch(() => null)) as {
    error?: { errors?: { reason?: string }[] };
  } | null;
  const reason = body?.error?.errors?.[0]?.reason ?? '';
  if (/^(user)?rateLimitExceeded$/i.test(reason)) return 'retry';
  return reason === 'storageQuotaExceeded' ? 'quota' : 'denied';
}

/** Peticiones a Google Drive con reintentos, tiempo máximo y cancelación. */
export class Drive {
  private readonly delay: NonNullable<Options['delay']>;

  constructor(private readonly options: Options) {
    this.delay = options.delay ?? wait;
  }

  private async request(url: string, init: RequestInit = {}, bytes = 0): Promise<Response> {
    const { signal, token } = this.options;
    for (let attempt = 1; ; attempt++) {
      signal.throwIfAborted();
      let failure: Awaited<ReturnType<typeof classify>> | 'offline' = 'retry';
      try {
        const response = await fetch(url, {
          ...init,
          headers: { ...(init.headers as Record<string, string>), Authorization: `Bearer ${token}` },
          signal: AbortSignal.any([signal, AbortSignal.timeout(REQUEST_TIMEOUT + Math.ceil(bytes / BYTES_PER_MS))]),
          cache: 'no-store',
          referrerPolicy: 'no-referrer',
        });
        // 409: el primer intento de crear el archivo llegó, aunque no la respuesta.
        if (response.ok || response.status === 409) return response;
        failure = await classify(response);
      } catch {
        signal.throwIfAborted();
        if (!navigator.onLine) failure = 'offline';
      }
      if (failure !== 'retry') throw new SyncError(failure);
      if (attempt === MAX_ATTEMPTS) throw new SyncError('network');
      await this.delay(BASE_DELAY * 2 ** (attempt - 1) + Math.random() * BASE_DELAY, signal);
    }
  }

  private async json<T>(url: string, init?: RequestInit): Promise<T> {
    return (await (await this.request(url, init)).json()) as T;
  }

  private send<T>(url: string, method: 'POST' | 'PATCH', body: unknown): Promise<T> {
    return this.json(url, {
      method,
      headers: { 'Content-Type': 'application/json; charset=UTF-8' },
      body: JSON.stringify(body),
    });
  }

  private async listAll(query: string, orderBy = 'createdTime'): Promise<DriveFile[]> {
    const files: DriveFile[] = [];
    let pageToken: string | undefined;
    do {
      const params = new URLSearchParams({
        q: query,
        orderBy,
        pageSize: '1000',
        spaces: 'drive',
        fields: `nextPageToken,incompleteSearch,files(${FILE_FIELDS})`,
        ...(pageToken ? { pageToken } : {}),
      });
      const page = await this.json<{
        files?: DriveFile[];
        nextPageToken?: string;
        incompleteSearch?: boolean;
      }>(`${API}/files?${params.toString()}`);
      // Con una lista a medias parecería que faltan archivos o lápidas.
      if (!page.files || page.incompleteSearch) throw new SyncError('network');
      files.push(...page.files);
      pageToken = page.nextPageToken;
    } while (pageToken);
    return files;
  }

  /** Identificador opaco de la cuenta. No se pide el nombre ni el correo. */
  async account(): Promise<string> {
    const { user } = await this.json<{ user?: { permissionId?: string } }>(
      `${API}/about?fields=user(permissionId)`,
    );
    if (!user?.permissionId) throw new SyncError('unexpected');
    return user.permissionId;
  }

  private async file(id: string): Promise<DriveFile | null> {
    try {
      const file = await this.json<DriveFile>(
        `${API}/files/${encodeURIComponent(id)}?fields=${FILE_FIELDS}`,
      );
      return file.trashed ? null : file;
    } catch (error) {
      if (error instanceof SyncError && error.kind === 'missing') return null;
      throw error;
    }
  }

  /**
   * Carpeta de la aplicación. Se mantiene la conocida mientras exista, aunque se haya movido o
   * renombrado en Drive. Si no hay, se crea.
   */
  async folder(name: string, known: string | undefined): Promise<string> {
    if (known && (await this.file(known))) return known;
    const query = `name = ${quote(name)} and mimeType = '${FOLDER}' and trashed = false`;
    const [existing] = await this.listAll(query);
    if (existing) return existing.id;
    const created = await this.send<DriveFile>(`${API}/files?fields=id`, 'POST', {
      name,
      mimeType: FOLDER,
    });
    // Dos dispositivos pueden crearla a la vez: los dos se quedan con la más antigua.
    const [oldest] = await this.listAll(query);
    return oldest?.id ?? created.id;
  }

  /** Metadatos y contenido en la misma operación: nunca queda uno sin el otro. */
  private async upload(
    method: 'POST' | 'PATCH',
    path: string,
    metadata: Record<string, unknown>,
    content: Content,
  ): Promise<DriveFile | null> {
    const body = typeof content === 'string' ? new Blob([content], { type: 'text/markdown' }) : content;
    const type = /^image\//.test(body.type) ? body.type : `${body.type}; charset=UTF-8`;
    const json = JSON.stringify({ ...metadata, mimeType: body.type });
    let response: Response;
    if (body.size < MULTIPART_LIMIT) {
      const boundary = `markdown-studio-${crypto.randomUUID()}`;
      response = await this.request(`${UPLOAD}${path}?uploadType=multipart&fields=${FILE_FIELDS}`, {
        method,
        headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
        body: new Blob([
          `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${json}\r\n`,
          `--${boundary}\r\nContent-Type: ${type}\r\n\r\n`,
          body,
          `\r\n--${boundary}--`,
        ]),
      }, body.size);
    } else {
      const start = await this.request(
        `${UPLOAD}${path}?uploadType=resumable&fields=${FILE_FIELDS}`,
        {
          method,
          headers: {
            'Content-Type': 'application/json; charset=UTF-8',
            'X-Upload-Content-Type': type,
          },
          body: json,
        },
      );
      if (start.status === 409) return null;
      const session = start.headers.get('Location');
      if (!session?.startsWith('https://www.googleapis.com/')) throw new SyncError('unexpected');
      response = await this.request(session, {
        method: 'PUT',
        headers: { 'Content-Type': type },
        body,
      }, body.size);
    }
    return response.status === 409 ? null : ((await response.json()) as DriveFile);
  }

  remote(folderId: string): Remote {
    const read = (file: DriveFile): RemoteFile => ({
      id: file.id,
      name: file.name ?? '',
      description: file.description ?? '',
      createdTime: file.createdTime ?? '',
      ...(file.sha256Checksum ? { sha256: file.sha256Checksum.toLowerCase() } : {}),
    });
    /** Si Drive recortara la descripción, otro dispositivo no entendería el archivo. */
    const checked = (file: DriveFile | null, description: string): RemoteFile => {
      if (file?.description !== description) throw new SyncError('unexpected');
      return read(file);
    };
    return {
      list: async () =>
        (await this.listAll(`${quote(folderId)} in parents and trashed = false`)).map(read),
      get: async (id) => {
        const file = await this.file(id);
        return file && read(file);
      },
      download: async (id) =>
        (await this.request(`${API}/files/${encodeURIComponent(id)}?alt=media`)).text(),
      downloadBytes: async (id, size) =>
        (await this.request(`${API}/files/${encodeURIComponent(id)}?alt=media`, {}, size)).arrayBuffer(),
      create: async (name, description, content) => {
        // Con un `id` pedido antes, repetir la creación no deja dos archivos.
        const { ids } = await this.json<{ ids?: string[] }>(
          `${API}/files/generateIds?count=1&space=drive`,
        );
        const id = ids?.[0];
        if (!id) throw new SyncError('unexpected');
        const metadata = { id, name, description, parents: [folderId] };
        const file = (await this.upload('POST', '', metadata, content)) ?? (await this.file(id));
        return checked(file, description);
      },
      update: async (id, description, content) =>
        checked(
          await this.upload('PATCH', `/${encodeURIComponent(id)}`, { description }, content),
          description,
        ),
      trash: async (id) => {
        await this.send(`${API}/files/${encodeURIComponent(id)}?fields=id`, 'PATCH', {
          trashed: true,
        });
      },
    };
  }
}
