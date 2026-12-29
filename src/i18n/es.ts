export const es = {
  appName: 'Markdown Studio',
  appSubtitle: 'Editor de notas y documentación',
  skipToContent: 'Saltar al contenido',
  untitled: 'Sin título',

  viewMode: 'Modo de vista',
  viewEditor: 'Editor',
  viewPreview: 'Vista previa',
  viewSplit: 'Dividido',

  appTheme: 'Tema de la aplicación',
  themeLight: 'Claro',
  themeDark: 'Oscuro',
  themeSystem: 'Sistema',
  language: 'Idioma',

  openMenu: 'Abrir menú',
  showSidebar: 'Mostrar barra lateral',
  hideSidebar: 'Ocultar barra lateral',
  sidebar: 'Barra lateral',
  documents: 'Documentos',
  application: 'Aplicación',

  settings: 'Ajustes',
  accessibility: 'Accesibilidad',
  about: 'Acerca de',
  close: 'Cerrar',

  editorLabel: 'Editor de Markdown',
  editorPlaceholder: 'Escribe en Markdown',
  previewEmpty: 'La vista previa aparece aquí cuando escribes en el editor.',
  previewPlain: 'Texto sin formato',

  statistics: 'Estadísticas del documento',
  words: (n: number) => (n === 1 ? '1 palabra' : `${n} palabras`),
  characters: (n: number) => (n === 1 ? '1 carácter' : `${n} caracteres`),
  readingTime: (min: number) => `${min} min de lectura`,

  statusClean: 'Sin cambios',
  statusMemory: 'Sin guardar. El texto se pierde al cerrar la pestaña.',

  errorEditor: 'El editor ha fallado. Tu texto sigue aquí y puedes seguir escribiendo.',
  errorPreview: 'La vista previa ha fallado. Tu texto no se ha visto afectado.',
  errorDialog: 'Esta ventana ha fallado. Tu texto no se ha visto afectado.',
  retry: 'Reintentar',

  a11yKeyboard: 'Teclado',
  a11yTab: 'Tab y Mayús+Tab recorren los controles y también salen del editor.',
  a11yArrows: 'Las flechas cambian de opción en el selector de vista.',
  a11yEscape: 'Escape cierra las ventanas y el menú.',
  a11yDisplay: 'Pantalla',
  a11yMotion: 'Las transiciones se desactivan si tu sistema pide reducir el movimiento.',
  a11yTheme: 'El tema Sistema sigue la preferencia de claro u oscuro de tu dispositivo.',

  aboutVersion: (version: string) => `Versión ${version}`,
  aboutPrivacy: 'Tu texto no sale de este dispositivo.',
  aboutLicense: 'Software libre con licencia MIT.',
};
