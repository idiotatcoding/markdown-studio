import type { SaveRequest } from './repository';

/**
 * Red de seguridad al cerrar: IndexedDB es asíncrono y el navegador puede cortar la escritura, pero
 * localStorage es síncrono. Lo que quede aquí se guarda en el siguiente inicio.
 */
const PREFIX = 'markdown-studio:unsaved:';
const ownKey = PREFIX + crypto.randomUUID();

/** Sin `hash`: calcularlo es asíncrono. */
export type JournalEntry = Pick<SaveRequest, 'doc' | 'text' | 'base' | 'saving'>;

/** Devuelve false si no cabe o el almacenamiento está bloqueado. */
export function writeJournal(entry: JournalEntry): boolean {
  try {
    localStorage.setItem(ownKey, JSON.stringify(entry));
    return true;
  } catch {
    return false;
  }
}

export function clearJournal(key = ownKey): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Almacenamiento bloqueado: tampoco se había escrito nada.
  }
}

export function readJournals(): { key: string; entry: JournalEntry }[] {
  try {
    return Object.keys(localStorage)
      .filter((key) => key.startsWith(PREFIX))
      .flatMap((key) => {
        try {
          return [{ key, entry: JSON.parse(localStorage.getItem(key) ?? '') as JournalEntry }];
        } catch {
          return [];
        }
      });
  } catch {
    return [];
  }
}
