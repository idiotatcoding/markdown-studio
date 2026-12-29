import { fromBase64, toBase64 } from '../storage/base64';

const TYPE = 'markdown-studio-encrypted-backup';
const VERSION = 1;
/** Lo que recomienda OWASP para PBKDF2 con SHA-256. */
const ITERATIONS = 600_000;
/** Un archivo ajeno no puede pedir un cálculo que no acabe nunca. */
const MAX_ITERATIONS = 10_000_000;
const CHUNK = 8 * 1024 * 1024;
const TAG = 16;
const MAX_HEADER = 1024;

interface Header {
  type: typeof TYPE;
  version: number;
  iterations: number;
  salt: string;
}

async function deriveKey(password: string, { salt, iterations }: Header): Promise<CryptoKey> {
  // La misma contraseña escrita en otro teclado puede llegar con los acentos por separado.
  const bytes = new TextEncoder().encode(password.normalize('NFC'));
  const material = await crypto.subtle.importKey('raw', bytes, 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: fromBase64(salt), iterations },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

/**
 * Cada parte lleva su número y si es la última: así no se pueden cambiar de orden, quitar ni cortar.
 * El número puede servir de `iv` porque la clave, con su sal al azar, solo se usa en un archivo.
 */
function parameters(header: string, index: number, last: boolean): AesGcmParams {
  const iv = new Uint8Array(12);
  const view = new DataView(iv.buffer);
  view.setUint32(0, index);
  view.setUint8(11, last ? 1 : 0);
  return { name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(header) };
}

/** Cifra por partes, para no tener el archivo entero en memoria. */
export async function encryptBackup(file: Blob, password: string): Promise<Blob> {
  const salt = await toBase64(new Blob([crypto.getRandomValues(new Uint8Array(16))]));
  const fields: Header = { type: TYPE, version: VERSION, iterations: ITERATIONS, salt };
  const header = JSON.stringify(fields);
  const key = await deriveKey(password, fields);
  const parts: BlobPart[] = [`${header}\n`];
  for (let index = 0, start = 0; index === 0 || start < file.size; index++, start += CHUNK) {
    const last = start + CHUNK >= file.size;
    const bytes = await file.slice(start, start + CHUNK).arrayBuffer();
    const sealed = await crypto.subtle.encrypt(parameters(header, index, last), key, bytes);
    parts.push(new Blob([sealed]));
  }
  return new Blob(parts, { type: 'application/octet-stream' });
}

async function readHeader(file: Blob): Promise<{ text: string; fields: Header } | null> {
  const start = new TextDecoder().decode(await file.slice(0, MAX_HEADER).arrayBuffer());
  const end = start.indexOf('\n');
  if (end === -1 || !start.startsWith('{')) return null;
  const text = start.slice(0, end);
  try {
    const fields = JSON.parse(text) as Partial<Header>;
    const { type, version, iterations, salt } = fields;
    if (type !== TYPE || typeof version !== 'number') return null;
    if (typeof salt !== 'string' || typeof iterations !== 'number') return null;
    return { text, fields: { type, version, iterations, salt } };
  } catch {
    return null;
  }
}

export const isEncrypted = async (file: Blob): Promise<boolean> => (await readHeader(file)) !== null;

export type DecryptError = 'not-a-backup' | 'newer-version' | 'wrong-password';

/** `wrong-password` también es un archivo dañado: el cifrado no permite distinguirlos. */
export async function decryptBackup(file: Blob, password: string): Promise<Blob | DecryptError> {
  const header = await readHeader(file);
  if (!header || header.fields.iterations > MAX_ITERATIONS) return 'not-a-backup';
  if (header.fields.version > VERSION) return 'newer-version';
  const { text, fields } = header;
  const body = file.slice(new TextEncoder().encode(text).length + 1);
  const parts: Blob[] = [];
  let key: CryptoKey;
  try {
    key = await deriveKey(password, fields);
  } catch {
    return 'not-a-backup';
  }
  const size = CHUNK + TAG;
  for (let index = 0, start = 0; index === 0 || start < body.size; index++, start += size) {
    const last = start + size >= body.size;
    const bytes = await body.slice(start, start + size).arrayBuffer();
    try {
      parts.push(new Blob([await crypto.subtle.decrypt(parameters(text, index, last), key, bytes)]));
    } catch {
      return 'wrong-password';
    }
  }
  return new Blob(parts, { type: 'application/json' });
}
