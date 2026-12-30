import { clearPending, markPending, read, type ReadTx, write, type WriteTx } from '../storage/database';
import type { DocumentTheme, Sha256 } from '../types';

export const THEMES_KEY = 'drive-themes';

/** Lo último que este tema tuvo en común con Drive. */
export interface ThemeBase {
  /** Hash del tema de este dispositivo. */
  local: Sha256 | '';
  /** Versión del archivo de Drive. */
  remote: string;
  /** Versión que se estaba subiendo: si se cortó la conexión, pudo llegar. */
  sending?: string;
}
export type ThemeBases = Record<string, ThemeBase>;

const themeBases = async (tx: ReadTx | WriteTx): Promise<ThemeBases> =>
  ((await (tx as ReadTx).objectStore('meta').get(THEMES_KEY))?.value ?? {}) as ThemeBases;

export const readThemes = (): Promise<{ themes: DocumentTheme[]; bases: ThemeBases }> =>
  read(async (tx) => ({
    themes: await tx.objectStore('themes').getAll(),
    bases: await themeBases(tx),
  }));

async function putBase(tx: WriteTx, id: string, base: ThemeBase | null): Promise<void> {
  const others = Object.entries(await themeBases(tx)).filter(([other]) => other !== id);
  const value: ThemeBases = { ...Object.fromEntries(others), ...(base && { [id]: base }) };
  await tx.objectStore('meta').put({ key: THEMES_KEY, value });
}

export const saveThemeBase = (id: string, base: ThemeBase | null): Promise<void> =>
  write((tx) => putBase(tx, id, base));

const sameTheme = (a: DocumentTheme | undefined, b: DocumentTheme | undefined): boolean =>
  JSON.stringify(a) === JSON.stringify(b);

/** El tema está en Drive tal cual. Lo que se haya cambiado durante la subida sigue pendiente. */
export const finishTheme = (theme: DocumentTheme, base: ThemeBase): Promise<void> =>
  write(async (tx) => {
    await putBase(tx, theme.id, base);
    const current = await tx.objectStore('themes').get(theme.id);
    if (sameTheme(current, theme)) await clearPending(tx, `theme:${theme.id}`);
  });

interface ThemeReplacement {
  expected: DocumentTheme | undefined;
  next: DocumentTheme | null;
  base: ThemeBase | null;
  copy?: DocumentTheme | undefined;
}

/**
 * Deja aquí la versión de Drive, o quita el tema si es null. Si ha cambiado desde que se decidió, no
 * toca nada y devuelve false. `copy` conserva lo que había como otro tema.
 */
export const replaceTheme = (
  id: string,
  { expected, next, base, copy }: ThemeReplacement,
): Promise<boolean> =>
  write(async (tx) => {
    const themes = tx.objectStore('themes');
    if (!sameTheme(await themes.get(id), expected)) return false;
    if (next) await themes.put(next);
    else await themes.delete(id);
    await clearPending(tx, `theme:${id}`);
    await putBase(tx, id, base);
    if (copy) {
      await themes.add(copy);
      await markPending(tx, `theme:${copy.id}`);
    }
    return true;
  });
