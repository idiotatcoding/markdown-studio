import { CORE_SCHEMA, type Event, load, parseEvents, YAMLException } from 'js-yaml';

/** Con este esquema, las fechas son texto y se quedan como están escritas. */
const OPTIONS = { schema: CORE_SCHEMA };

export type Scalar = string | number | boolean | null;

export interface Property {
  key: string;
  /** `other`: objetos, anclas y demás, que solo se editan en crudo. */
  kind: 'text' | 'boolean' | 'list' | 'other';
  value: unknown;
  /** Desde el principio de su línea hasta antes de la siguiente propiedad. */
  from: number;
  to: number;
  /** Después de los dos puntos. */
  colon: number;
  /** Escalar escrito en la misma línea, con sus comillas si las lleva. */
  scalar: { from: number; to: number } | null;
}

/** `line` empieza en 1 y es null si el error no está en una línea concreta. */
export type Parsed = { ok: true; properties: Property[] } | { ok: false; line: number | null };

type Values = Record<string, unknown>;

const isScalar = (value: unknown): value is Scalar => value === null || typeof value !== 'object';

function read(yaml: string): Values {
  if (yaml.trim() === '') return {};
  const value = load(yaml, OPTIONS);
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new TypeError('No es una lista de propiedades');
  }
  return value as Values;
}

/** Los `type` de los eventos de js-yaml, que no exporta sus nombres. */
const DOCUMENT = 1;
const SEQUENCE = 2;
const MAPPING = 3;
const SCALAR = 4;
type ScalarEvent = Extract<Event, { type: typeof SCALAR }>;
const POP = 6;
const PLAIN = 1;
const SINGLE_QUOTED = 2;
const DOUBLE_QUOTED = 3;

const isPlainNode = (event: Event): boolean =>
  !('tagStart' in event && event.tagStart !== -1) &&
  !('anchorStart' in event && event.anchorStart !== -1);

/** Pares de primer nivel: los eventos de cada clave y de su valor. */
function pairs(events: readonly Event[]): Event[][] {
  const found: Event[][] = [];
  let depth = 0;
  let nodes = 0;
  // Los dos primeros abren el documento y la lista de propiedades.
  for (const event of events.slice(2)) {
    if (event.type === POP) {
      if (depth === 0) break;
      depth--;
      found.at(-1)?.push(event);
      continue;
    }
    if (depth === 0 && nodes++ % 2 === 0) found.push([]);
    found.at(-1)?.push(event);
    if (event.type === DOCUMENT || event.type === SEQUENCE || event.type === MAPPING) depth++;
  }
  return found;
}

/** Dónde está escrito un valor, con sus comillas. null si está vacío o es un bloque, con `|` o `>`. */
function rangeOf({ style, valueStart, valueEnd }: ScalarEvent): Property['scalar'] {
  const quoted = style === SINGLE_QUOTED || style === DOUBLE_QUOTED;
  if (quoted) return { from: valueStart - 1, to: valueEnd + 1 };
  return style === PLAIN && valueEnd > valueStart ? { from: valueStart, to: valueEnd } : null;
}

/** Una lista que se puede editar como texto. Un elemento con comas no se podría distinguir de dos. */
const isSimpleList = (value: unknown): boolean =>
  Array.isArray(value) && value.every((item) => isScalar(item) && !/[,\n]/.test(String(item)));

export function parseProperties(yaml: string): Parsed {
  let values: Values;
  let events: Event[];
  if (yaml.trim() === '') return { ok: true, properties: [] };
  try {
    values = read(yaml);
    events = parseEvents(yaml, {});
  } catch (error) {
    const line = error instanceof YAMLException ? error.mark?.line : undefined;
    return { ok: false, line: line === undefined ? null : line + 1 };
  }
  const found = pairs(events);
  const starts = found.map(([key]) =>
    key?.type === SCALAR ? yaml.lastIndexOf('\n', key.valueStart - 1) + 1 : 0,
  );
  const properties = found.map(([key, first], index): Property => {
    const from = starts[index] ?? 0;
    let to = starts[index + 1] ?? yaml.length;
    // Las líneas en blanco y los comentarios de después no son del valor.
    to = from + yaml.slice(from, to).replace(/(?:\n[^\S\n]*|\n#.*)+$/, '').length;
    const name = key?.type === SCALAR ? yaml.slice(key.valueStart, key.valueEnd) : '';
    const colon = yaml.indexOf(':', key?.type === SCALAR ? key.valueEnd : from) + 1;
    const value = values[name];
    const base = { key: name, value, from, to, colon };
    const known = Object.hasOwn(values, name) && first !== undefined && isPlainNode(first);
    if (known && first.type === SCALAR && isScalar(value)) {
      const kind = typeof value === 'boolean' ? 'boolean' : 'text';
      return { ...base, kind, scalar: rangeOf(first) };
    }
    return { ...base, kind: known && isSimpleList(value) ? 'list' : 'other', scalar: null };
  });
  return { ok: true, properties };
}

/** ¿Se lee `text`, escrito tal cual, como este mismo valor? */
function readsAs(yaml: string, key: string, value: unknown): boolean {
  try {
    return JSON.stringify(read(yaml)[key]) === JSON.stringify(value);
  } catch {
    return false;
  }
}

function writeScalar(value: Scalar, quoted = false): string {
  if (value === null) return '';
  if (typeof value !== 'string') return String(value);
  // El JSON de una cadena es también YAML entre comillas dobles.
  return !quoted && readsAs(`k: ${value}`, 'k', value) ? value : JSON.stringify(value);
}

const writeItem = (value: Scalar): string => {
  if (value === null) return 'null';
  const text = writeScalar(value);
  return readsAs(`k: [${text}]`, 'k', [value]) ? text : JSON.stringify(value);
};

function writeValue(yaml: string, property: Property, value: Scalar | Scalar[]): string {
  const { from, to, colon, scalar } = property;
  const before = yaml.slice(from, colon);
  const old = yaml.slice(colon, to);
  if (Array.isArray(value)) {
    const inline = !old.trimStart().startsWith('-') || value.length === 0;
    if (inline) {
      const comment = /^[^\n]*\](\s+#[^\n]*)$/.exec(old)?.[1] ?? '';
      return `${before} [${value.map(writeItem).join(', ')}]${comment}`;
    }
    const indent = /\n([^\S\n]*)-/.exec(old)?.[1] ?? '';
    return `${before}\n${value.map((item) => `${indent}- ${writeItem(item)}`).join('\n')}`;
  }
  if (scalar) {
    const text = writeScalar(value, yaml[scalar.from] === '"');
    return yaml.slice(from, scalar.from) + text + yaml.slice(scalar.to, to);
  }
  const comment = /^\s*(#[^\n]*)$/.exec(old)?.[1];
  return `${before} ${writeScalar(value)}${comment ? ` ${comment}` : ''}`;
}

/** El resto debe leerse igual que antes: si no, no se cambia nada. */
function checked(before: string, after: string, key: string, value: unknown): string | null {
  try {
    // Con `undefined`, la propiedad no llega al JSON con el que se compara.
    const expected = { ...read(before), [key]: value };
    if (after.trim() === '') return JSON.stringify(expected) === '{}' ? '' : null;
    return JSON.stringify(read(after)) === JSON.stringify(expected) ? after : null;
  } catch {
    return null;
  }
}

/** Cambia una propiedad sin tocar las demás ni sus comentarios. null si no se ha podido. */
export function setProperty(yaml: string, key: string, value: Scalar | Scalar[]): string | null {
  const parsed = parseProperties(yaml);
  const property = parsed.ok && parsed.properties.find((other) => other.key === key);
  if (!property) return null;
  const { from, to } = property;
  const after = yaml.slice(0, from) + writeValue(yaml, property, value) + yaml.slice(to);
  return checked(yaml, after, key, value);
}

export function removeProperty(yaml: string, key: string): string | null {
  const parsed = parseProperties(yaml);
  const property = parsed.ok && parsed.properties.find((other) => other.key === key);
  if (!property) return null;
  const after = yaml.slice(0, property.from) + yaml.slice(property.to).replace(/^\n/, '');
  return checked(yaml, after.replace(/\n$/, ''), key, undefined);
}

/** Valor escrito en el formulario: `true`, `12` y `[a, b]` se entienden como en YAML. */
function readValue(text: string): Scalar | Scalar[] {
  try {
    const value = read(`k: ${text}`)['k'];
    if (isScalar(value)) return value;
    if (Array.isArray(value) && value.every(isScalar)) return value;
  } catch {
    // No es YAML: es texto.
  }
  return text;
}

export function addProperty(yaml: string, key: string, text: string): string | null {
  const value = readValue(text);
  const written = Array.isArray(value) ? `[${value.map(writeItem).join(', ')}]` : writeScalar(value);
  const before = yaml.replace(/\n+$/, '');
  return checked(yaml, `${before && `${before}\n`}${key}: ${written}`.trimEnd(), key, value);
}
