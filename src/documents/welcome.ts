export interface Welcome {
  nombre: string;
  /** `commands`: el atajo de los comandos, o vacío si no hay teclado y se abren desde el menú. */
  contenido: (commands: string) => string;
}

/** Los atajos posibles: con ellos se reconoce la bienvenida aunque no se sepa en qué equipo se creó. */
const SHORTCUTS = ['Ctrl+K', 'Cmd+K', ''];

/** ¿Es el texto con el que la crea la aplicación, sin tocar? */
export const isWelcome = (text: string, welcomes: readonly Welcome[]): boolean =>
  welcomes.some(({ contenido }) => SHORTCUTS.some((keys) => contenido(keys) === text));
