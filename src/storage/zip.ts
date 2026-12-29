/** Lo justo del formato ZIP para llevar notas e imágenes de un sitio a otro. Sin ZIP64 ni cifrado. */

const LOCAL = 0x04034b50;
const CENTRAL = 0x02014b50;
const END = 0x06054b50;
const LOCAL_SIZE = 30;
const CENTRAL_SIZE = 46;
const END_SIZE = 22;
const STORED = 0;
const DEFLATED = 8;
const UTF8 = 0x0800;
const MAX_ENTRIES = 0xffff;
const MAX_BYTES = 0xffffffff;

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let value = n;
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? (value >>> 1) ^ 0xedb88320 : value >>> 1;
  return value;
});

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  // Con `for...of`, una imagen de 5 MB tarda varias veces más.
  for (let i = 0; i < bytes.length; i++) {
    crc = (crc >>> 8) ^ (TABLE[(crc ^ (bytes[i] ?? 0)) & 0xff] ?? 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/** Pasa los bytes por una transformación. Falla si el resultado supera `limit`. */
async function transform(
  bytes: Uint8Array<ArrayBuffer>,
  through: ReadableWritablePair<Uint8Array<ArrayBuffer>, BufferSource>,
  limit = Infinity,
): Promise<Uint8Array<ArrayBuffer>> {
  const writer = through.writable.getWriter();
  // Los fallos llegan también por la lectura.
  writer.write(bytes).catch(() => undefined);
  writer.close().catch(() => undefined);
  const reader = through.readable.getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  for (let next = await reader.read(); !next.done; next = await reader.read()) {
    size += next.value.length;
    if (size > limit) {
      await reader.cancel();
      throw new RangeError('Demasiado grande');
    }
    chunks.push(next.value);
  }
  const result = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    result.set(chunk, at);
    at += chunk.length;
  }
  return result;
}

/** Fecha y hora de MS-DOS, que empieza en 1980 y va de dos en dos segundos. */
function dosTime(at: number): number {
  const date = new Date(at);
  const year = Math.min(127, Math.max(0, date.getFullYear() - 1980));
  return (
    ((year << 25) | ((date.getMonth() + 1) << 21) | (date.getDate() << 16)) +
    ((date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1))
  );
}

export interface ZipSource {
  /** Ruta completa, con `/`. */
  name: string;
  modified: number;
  /** El texto se comprime; las imágenes ya lo están. */
  content: string | Blob;
}

/** De uno en uno: no hace falta tener todo el contenido en memoria a la vez. */
export async function createZip(
  sources: Iterable<ZipSource> | AsyncIterable<ZipSource>,
): Promise<Blob> {
  const parts: Blob[] = [];
  const central: Uint8Array<ArrayBuffer>[] = [];
  let offset = 0;
  for await (const { name, modified, content } of sources) {
    const path = new TextEncoder().encode(name);
    const isText = typeof content === 'string';
    const bytes = isText ? new TextEncoder().encode(content) : new Uint8Array(await content.arrayBuffer());
    const data = isText ? await transform(bytes, new CompressionStream('deflate-raw')) : bytes;

    const header = new DataView(new ArrayBuffer(CENTRAL_SIZE));
    header.setUint32(0, CENTRAL, true);
    header.setUint16(4, 20, true);
    // Desde aquí hasta la longitud del nombre, igual que en la cabecera local.
    header.setUint16(6, 20, true);
    header.setUint16(8, UTF8, true);
    header.setUint16(10, isText ? DEFLATED : STORED, true);
    header.setUint32(12, dosTime(modified), true);
    header.setUint32(16, crc32(bytes), true);
    header.setUint32(20, data.length, true);
    header.setUint32(24, bytes.length, true);
    header.setUint16(28, path.length, true);
    header.setUint32(42, offset, true);
    const local = new Uint8Array(LOCAL_SIZE);
    new DataView(local.buffer).setUint32(0, LOCAL, true);
    local.set(new Uint8Array(header.buffer, 6, LOCAL_SIZE - 4), 4);

    parts.push(new Blob([local, path, data]));
    central.push(new Uint8Array(header.buffer), path);
    offset += LOCAL_SIZE + path.length + data.length;
  }
  const count = central.length / 2;
  const size = central.reduce((sum, { length }) => sum + length, 0);
  if (count >= MAX_ENTRIES || offset + size >= MAX_BYTES) throw new RangeError('Demasiado grande');
  const end = new DataView(new ArrayBuffer(END_SIZE));
  end.setUint32(0, END, true);
  end.setUint16(8, count, true);
  end.setUint16(10, count, true);
  end.setUint32(12, size, true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, end], { type: 'application/zip' });
}

export interface ZipEntry {
  name: string;
  /** Lo que dice el archivo: `read` lo comprueba. */
  size: number;
  read: () => Promise<Uint8Array<ArrayBuffer>>;
}

function decodeName(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

/** Archivos del ZIP, sin las carpetas. Falla si no es un ZIP que se pueda leer. */
export async function readZip(file: Blob): Promise<ZipEntry[]> {
  // Al final puede haber un comentario de hasta 64 KB.
  const tailStart = Math.max(0, file.size - END_SIZE - 0xffff);
  const tail = new DataView(await file.slice(tailStart).arrayBuffer());
  let end = tail.byteLength - END_SIZE;
  while (end >= 0 && tail.getUint32(end, true) !== END) end--;
  if (end < 0) throw new TypeError('No es un ZIP');
  const count = tail.getUint16(end + 10, true);
  const size = tail.getUint32(end + 12, true);
  const start = tail.getUint32(end + 16, true);
  if (count === MAX_ENTRIES || start === MAX_BYTES) throw new TypeError('ZIP64 no admitido');
  const directory = await file.slice(start, start + size).arrayBuffer();
  const view = new DataView(directory);

  const entries: ZipEntry[] = [];
  let at = 0;
  for (let n = 0; n < count; n++) {
    if (view.getUint32(at, true) !== CENTRAL) throw new TypeError('ZIP dañado');
    const flags = view.getUint16(at + 8, true);
    const method = view.getUint16(at + 10, true);
    const crc = view.getUint32(at + 16, true);
    const packed = view.getUint32(at + 20, true);
    const original = view.getUint32(at + 24, true);
    const nameLength = view.getUint16(at + 28, true);
    const offset = view.getUint32(at + 42, true);
    const name = decodeName(new Uint8Array(directory, at + CENTRAL_SIZE, nameLength));
    at += CENTRAL_SIZE + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    if (/[\\/]$/.test(name)) continue;

    const read = async () => {
      if (flags & 1 || (method !== STORED && method !== DEFLATED)) throw new TypeError('No admitido');
      const local = new DataView(await file.slice(offset, offset + LOCAL_SIZE).arrayBuffer());
      // Los campos de longitud variable pueden medir distinto aquí que en el directorio.
      const from =
        offset + LOCAL_SIZE + local.getUint16(26, true) + local.getUint16(28, true);
      const data = new Uint8Array(await file.slice(from, from + packed).arrayBuffer());
      const bytes =
        method === STORED
          ? data
          : await transform(data, new DecompressionStream('deflate-raw'), original);
      if (bytes.length !== original || crc32(bytes) !== crc) throw new TypeError('ZIP dañado');
      return bytes;
    };
    entries.push({ name: name.replace(/\\/g, '/'), size: original, read });
  }
  return entries;
}
