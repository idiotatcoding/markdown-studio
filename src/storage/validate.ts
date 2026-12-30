/** Comprobaciones de lo que llega de fuera: un archivo, un enlace o Google Drive. */

import type { Sha256 } from '../types';

export type Raw = Partial<Record<string, unknown>>;

export const isObject = (value: unknown): value is Raw =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

export const strings = (value: unknown): string[] =>
  list(value).filter((item) => typeof item === 'string');

export const isId = (value: unknown): value is string =>
  typeof value === 'string' && /^[\w-]{1,100}$/.test(value);

export const isHash = (value: unknown): value is Sha256 =>
  typeof value === 'string' && /^sha256:[0-9a-f]{64}$/.test(value);

export const isTime = (value: unknown): value is number =>
  Number.isFinite(value) && Number(value) >= 0;

export const isRevision = (value: unknown): value is number =>
  Number.isSafeInteger(value) && Number(value) >= 0;

/** null si no es JSON. */
export function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** Un objeto vacío si no es JSON o no contiene un objeto. */
export function parseObject(text: string): Raw {
  const value = parseJson(text);
  return isObject(value) ? value : {};
}
