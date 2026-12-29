import { attempt } from '../documents/actions';
import { announceBackup } from '../documents/changes';
import { cleanName, uniqueName } from '../documents/model';
import { clearPending, markPending, write } from '../storage/database';
import type { DocumentTheme } from '../types';
import { downloadBlob, safeFileName } from '../ui/download';
import {
  MAX_THEME_BYTES,
  parseThemeFile,
  serializeTheme,
  type ThemeError,
  type ThemeFields,
} from './format';
import { announceThemes, customThemes, PRESET_NAMES } from './library';

export const isPreset = (id: string): boolean => Object.hasOwn(PRESET_NAMES, id);

/** Nombre que no usa ningún otro tema, tampoco los de serie. */
export function freeThemeName(name: string, id?: string): string {
  const others = (customThemes.get() ?? []).filter((theme) => theme.id !== id);
  return uniqueName(cleanName(name), [
    ...Object.values(PRESET_NAMES),
    ...others.map(({ nombre }) => nombre),
  ]);
}

/** Crea un tema propio o, con `id`, cambia uno que ya existe. Devuelve null si no se ha guardado. */
export const saveTheme = (fields: ThemeFields, id?: string): Promise<DocumentTheme | null> =>
  attempt(async () => {
    const theme: DocumentTheme = {
      nombre: freeThemeName(fields.nombre, id),
      ...(fields.design ? { design: fields.design } : {}),
      headingStyle: fields.headingStyle,
      colors: fields.colors,
      ...(fields.night ? { night: fields.night } : {}),
      typography: fields.typography,
      id: id ?? crypto.randomUUID(),
    };
    await write(async (tx) => {
      await tx.objectStore('themes').put(theme);
      await markPending(tx, `theme:${theme.id}`);
    });
    await announceThemes();
    return theme;
  });

/** Los documentos que lo usaban conservan su `temaId`: si el tema vuelve con un backup, lo recuperan. */
export const deleteTheme = (id: string): Promise<boolean | null> =>
  attempt(async () => {
    await write(async (tx) => {
      await tx.objectStore('themes').delete(id);
      await clearPending(tx, `theme:${id}`);
    });
    await announceThemes();
    announceBackup();
    return true;
  });

export async function downloadTheme(theme: DocumentTheme): Promise<void> {
  const text = await serializeTheme(theme);
  downloadBlob(
    new Blob([text], { type: 'application/json' }),
    `${safeFileName(theme.nombre)}.json`,
  );
}

/** Siempre crea un tema nuevo. */
export async function importTheme(file: File): Promise<DocumentTheme | ThemeError | null> {
  if (file.size > MAX_THEME_BYTES) return { error: 'too-large' };
  let text: string;
  try {
    text = await file.text();
  } catch {
    return { error: 'not-a-theme' };
  }
  const fields = await parseThemeFile(text);
  return 'error' in fields ? fields : saveTheme(fields);
}
