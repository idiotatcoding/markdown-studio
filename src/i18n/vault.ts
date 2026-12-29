import { usePreferences } from '../state/preferences';
import type { Locale } from '../types';

/** Textos de las ventanas que se descargan al abrirlas: aquí no pesan en la carga inicial. */
const es = {
  save: 'Guardar',
  name: 'Nombre',
  folder: 'Carpeta',
  folderHint: 'Separa las subcarpetas con /. Vacío para dejarlo fuera de carpetas.',
  folderPathHint:
    'Escribe la ruta completa, con / entre las subcarpetas. Si ya existe, se juntan las dos carpetas.',
  folderRenamed: (name: string) => `La carpeta ahora es «${name}».`,
  movedTo: (n: number, folder: string) =>
    `${n === 1 ? '1 documento movido' : `${n} documentos movidos`} ${
      folder ? `a «${folder}»` : 'fuera de carpetas'
    }.`,
  renamedToFit: (n: number) =>
    n === 1
      ? '1 ha cambiado de nombre porque ya había otro igual.'
      : `${n} han cambiado de nombre porque ya había otros iguales.`,
  trashed: (n: number) =>
    n === 1 ? '1 documento enviado a la papelera.' : `${n} documentos enviados a la papelera.`,
  listOptions: 'Opciones de la lista',
  orders: {
    modified: 'Ordenar por último cambio',
    created: 'Ordenar por fecha de creación',
    name: 'Ordenar por nombre',
  },
  folderTree: 'Agrupar por carpetas',
  closeFolders: 'Plegar las carpetas',
  openFolders: 'Desplegar las carpetas',
  selectMany: 'Seleccionar varios',
  selection: 'Documentos seleccionados',
  selected: (n: number) => (n === 1 ? '1 seleccionado' : `${n} seleccionados`),
  selectAll: 'Seleccionar todos',
  endSelection: 'Dejar de seleccionar',
  tagsHint: 'Separa las etiquetas con comas.',
  cannotUndo: 'No se puede deshacer.',
  confirmPurge: (name: string) => `Se borrará «${name}» con todas sus versiones.`,
  confirmEmptyTrash: (n: number) =>
    n === 1
      ? 'Se borrará 1 documento con todas sus versiones.'
      : `Se borrarán ${n} documentos con todas sus versiones.`,
  confirmAccept: (name: string) =>
    `Se borrará «${name}» con todas sus versiones, incluidos los cambios que quedaban sin guardar.`,
  documentGone: 'Este documento ya no existe.',
  themeGone: 'Este tema ya no existe.',
  confirmDeleteTheme: (name: string, used: number) =>
    `Se eliminará el tema «${name}».${
      used > 0
        ? ` ${used === 1 ? '1 documento que lo usa pasa' : `${used} documentos que lo usan pasan`} a verse con «Cuaderno suizo».`
        : ''
    }`,

  historyHint: (max: number, days: number) =>
    `Se conservan ${max} versiones por documento. Las automáticas duran ${days} días.`,
  saveVersion: 'Guardar versión ahora',
  versionSaved: 'Versión guardada.',
  versionExists: 'La última versión ya es igual al texto actual.',
  versionRestored: 'Versión restaurada. El texto anterior queda en el historial.',
  version: 'Versión',
  noVersions: 'Todavía no hay versiones de este documento.',
  reasons: {
    manual: 'manual',
    'before-sync': 'antes de sincronizar',
    'before-replace': 'antes de reemplazar',
    'before-rename': 'antes de actualizar los enlaces',
    'before-restore': 'antes de restaurar',
    'large-change': 'antes de un cambio grande',
  },
  changesSince: 'Cambios desde esa versión',
  differences: 'Diferencias',
  noDifferences: 'Es igual al texto actual.',
  skippedLines: (n: number) => (n === 1 ? '1 línea más' : `${n} líneas más`),
  restoreVersion: 'Restaurar esta versión',

  searchFor: 'Buscar en nombre, contenido y etiquetas',
  regex: 'Expresión regular',
  matchCase: 'Distinguir mayúsculas',
  onlyFavorites: 'Solo favoritos',
  replace: 'Reemplazar',
  replaceWith: 'Reemplazar por',
  replaceHint: 'Solo cambia el contenido. Antes se guarda una versión de cada documento.',
  replaceHintRegex:
    'Solo cambia el contenido. Usa $1 para el primer grupo. Antes se guarda una versión de cada documento.',
  replaceAll: (matches: number, documents: number) =>
    `Reemplazar ${matches} en ${documents === 1 ? '1 documento' : `${documents} documentos`}`,
  replaceIn: (name: string) => `Reemplazar en ${name}`,
  replaced: (changed: number, skipped: number) =>
    `${changed === 1 ? '1 documento cambiado' : `${changed} documentos cambiados`}.${
      skipped > 0 ? ` ${skipped} sin tocar porque cambiaron entretanto.` : ''
    }`,
  removedText: (text: string) => `Se quita: ${text}`,
  addedText: (text: string) => `Se pone: ${text}`,
  matches: (n: number) => (n === 1 ? '1 coincidencia' : `${n} coincidencias`),
  matchingTags: (tags: string) => `Etiquetas: ${tags}`,
  showMore: (n: number) => `Mostrar ${n} más`,
  resultCount: (matches: number, documents: number) =>
    documents === 0
      ? 'Sin resultados.'
      : `${matches === 1 ? '1 coincidencia' : `${matches} coincidencias`} en ${
          documents === 1 ? '1 documento' : `${documents} documentos`
        }.`,
  onlyFirst: (shown: number, total: number) =>
    `Se muestran ${shown} documentos de ${total}. Solo se reemplaza en los que se muestran.`,
  invalidRegex: 'La expresión regular no es válida.',
  searchTimeout: 'La búsqueda tarda demasiado. Prueba con una expresión más sencilla.',

  export: 'Exportar',
  import: 'Importar',
  backupContents:
    'Un archivo con todos los documentos, las imágenes, los temas propios, los ajustes y el registro de borrados.',
  includeHistory: 'Incluir el historial de versiones',
  protectBackup: 'Proteger con contraseña',
  passwordHint:
    'El archivo va cifrado. La contraseña no se guarda en ningún sitio: si la olvidas, no se puede recuperar lo que contiene.',
  password: 'Contraseña',
  repeatPassword: 'Repite la contraseña',
  shortPassword: (min: number) => `La contraseña debe tener al menos ${min} caracteres.`,
  differentPasswords: 'Las contraseñas no coinciden.',
  backupPassword: 'Contraseña de este backup',
  unlock: 'Abrir',
  noBackup: 'Todavía no has hecho ningún backup en este dispositivo.',
  lastBackup: (date: string) => `Último backup: ${date}.`,
  downloadBackup: 'Descargar backup',
  importHint: 'Añade lo que falte. No sobrescribe ni elimina nada de este dispositivo.',
  markdownZip: 'Todo en Markdown',
  markdownZipHint:
    'Un .zip con los documentos en sus carpetas y sus imágenes, para usarlos en otro programa. No sustituye al backup: no lleva la papelera, los favoritos, las etiquetas ni los temas.',
  downloadZip: 'Descargar .zip',
  backupFile: 'Archivo de backup',
  backupErrors: {
    'not-a-backup': 'Este archivo no es un backup de Markdown Studio.',
    'newer-version': 'Este backup es de una versión más reciente. Actualiza la aplicación.',
    'unreadable-file': 'No se ha podido leer el archivo.',
    'wrong-password': 'La contraseña no es correcta o el archivo está dañado.',
  },
  backupSummary: (date: string, documents: number, assets: number) =>
    `Backup del ${date}, con ${documents === 1 ? '1 documento' : `${documents} documentos`} y ${
      assets === 1 ? '1 imagen' : `${assets} imágenes`
    }.`,
  checksumOk: 'La suma SHA-256 es correcta.',
  checksumFailed:
    'La suma SHA-256 no coincide: el archivo está dañado o alguien lo ha cambiado. Los documentos afectados se importan aparte.',
  restoreSettings: 'Aplicar también sus ajustes',
  importBackup: 'Importar backup',
  damagedName: (name: string) => `${name} (dañado)`,
  report: 'Resultado',
  backupEmpty: 'El backup no tenía documentos.',
  outcomes: {
    added: (n: number) => `Añadidos: ${n}`,
    same: (n: number) => `Ya estaban: ${n}`,
    kept: (n: number) =>
      `Mismo texto, pero otro nombre, carpeta, etiquetas o papelera. Se quedan como aquí: ${n}`,
    conflict: (n: number) => `Con otro texto en este dispositivo. Se conservan los dos: ${n}`,
    recovered: (n: number) => `Recuperados después de haberlos borrado aquí: ${n}`,
    damaged: (n: number) => `Dañados, importados aparte: ${n}`,
  },
  savedAs: (from: string, to: string) => `${from}: guardado como ${to}`,
  assetsAdded: (n: number) => `Imágenes añadidas: ${n}`,
  assetConflicts: (n: number) => `Imágenes distintas que no se han sustituido: ${n}`,
  snapshotsAdded: (n: number) => `Versiones añadidas al historial: ${n}`,
  themesAdded: (n: number) => `Temas añadidos: ${n}`,
  themeConflicts: (n: number) => `Temas distintos de los de este dispositivo. Se conservan los dos: ${n}`,
  unreadable: (n: number) => `Elementos que no se han podido leer: ${n}`,

  reminder: 'Tienes cambios sin respaldar. Un backup los protege si se borran los datos del navegador.',
  backupNow: 'Respaldar ahora',
  safariNotice:
    'Safari puede borrar tus documentos si pasas siete días usándolo sin abrir esta página. Haz backups o activa Google Drive. Añadirla a la pantalla de inicio también lo evita, pero ahí empieza vacía: descarga antes un backup e impórtalo en ella.',
  understood: 'Entendido',
  snooze: 'Posponer 1 día',
  reminderEnabled: 'Recordar el backup',
  reminderInterval: 'Con cambios sin respaldar desde hace',
  days: (n: number) => (n === 1 ? '1 día' : `${n} días`),

  renamedFiles: 'Con otro nombre, porque ya existía',
  skippedFiles: 'No importados',
  skipReasons: {
    type: 'no es un archivo .md ni una imagen',
    size: 'supera los 10 MB',
    read: 'no se ha podido leer',
    image: 'imagen no admitida o de más de 5 MB',
    unused: 'ningún documento importado la usa',
  },

  protectedStorage: 'Almacenamiento protegido',
  spaceUsed: 'Espacio usado',
  spaceAvailable: 'Espacio máximo',
  savedVersions: 'Versiones guardadas',
  images: 'Imágenes',
  tombstones: 'Registro de borrados',
  dataFormat: 'Formato de los datos',
  appVersion: 'Versión de la aplicación',
  unknown: 'No disponible',
  yes: 'Sí',
  no: 'No',
  protectedHint: 'El navegador no borrará tus documentos por falta de espacio.',
  unprotectedHint:
    'Si falta espacio, el navegador podría borrar tus documentos. Haz backups con frecuencia.',
  requestProtection: 'Solicitar protección',
  protectionDenied: 'El navegador no la ha concedido. Suele hacerlo al instalar o usar más la aplicación.',
  offline: 'Uso sin conexión',
  offlineReady: 'Listo',
  offlinePending: 'Descargando',
  offlineBasic: 'Lo básico',
  offlineComplete: 'Todo está guardado en este dispositivo: la aplicación entera funciona sin conexión.',
  offlinePartial:
    'Escribir, leer y exportar funciona sin conexión. Para no gastar datos, los diagramas, las fórmulas, los colores del código y las fuentes de otros temas se guardan cuando los usas.',
  downloadAll: (megabytes: string) => `Descargar todo (${megabytes} MB)`,
  offlineUnavailable: 'No disponible',
  activity: 'Actividad',
  activityHint: 'Desde que abriste la aplicación. Solo está en la memoria de esta pestaña.',
  metrics: {
    start: 'Arranque',
    render: 'Renderizado',
    save: 'Guardado',
  },
  timing: (median: string, p95: string, n: number) => `${median} ms, p95 ${p95} ms (${n})`,
  noFailures: 'Sin fallos.',
  failureCount: (n: number) => (n === 1 ? '1 fallo' : `${n} fallos`),
  failures: {
    render: 'La vista previa no respondió',
    save: 'No se pudo guardar',
    storage: 'No se pudo abrir el almacenamiento',
    network: 'Fallo de red',
    sync: 'Falló la sincronización',
    interface: 'Falló una parte de la interfaz',
    unexpected: 'Error inesperado',
  },
  downloadDiagnostics: 'Descargar diagnóstico',
  diagnosticsHint:
    'Incluye estos datos, la versión del navegador y el registro. No incluye textos, nombres de documentos ni direcciones.',

  a11yKeyboard: 'Teclado',
  a11yToolbar: 'Las flechas, Inicio y Fin recorren la barra de formato.',
  a11ySlash: 'Escribe / al principio de una línea para insertar bloques.',
  a11yArrows: 'Las flechas cambian de opción en el selector de vista.',
  a11yMenu: 'En los menús, las flechas cambian de opción e Intro la elige.',
  a11yShortcuts: (key: (keys: string) => string) =>
    `${key('K')} abre los comandos, ${key('P')} un documento, ${key('O')} el índice y ${key('Shift+F')} busca en todo.`,
  a11yViews: (key: (keys: string) => string) =>
    `${key('S')} guarda ya, ${key('E')} alterna editor y vista previa, y ${key('1')}, ${key('2')} y ${key('3')} cambian de vista. Si el navegador se queda un atajo, la acción está en los comandos.`,
  a11yLinks: (key: (keys: string) => string) =>
    `Escribe [[ para enlazar otro documento. ${key('clic')} abre el enlace; con el teclado, está en los comandos.`,
  a11yEscape: 'Escape cierra las ventanas y el menú.',
  a11yDisplay: 'Pantalla',
  a11yMotion: 'Las transiciones se desactivan si tu sistema pide reducir el movimiento.',
  a11yTheme: 'El tema Sistema sigue la preferencia de claro u oscuro de tu dispositivo.',

  aboutVersion: (version: string) => `Versión ${version}`,
  aboutPrivacy:
    'Tu texto no sale de este dispositivo, salvo que actives la sincronización con tu Google Drive.',
  aboutLicense: 'Software libre con licencia MIT.',

  updateReady: 'Nueva versión disponible',
  update: 'Actualizar',
  cannotUpdate: 'No se ha actualizado: hay texto que no se puede guardar. Descárgalo antes.',
  openedCopy: 'Se ha abierto una copia. Los cambios no se guardan en el archivo original.',
};

export type VaultDictionary = typeof es;

const en: VaultDictionary = {
  save: 'Save',
  name: 'Name',
  folder: 'Folder',
  folderHint: 'Separate subfolders with /. Leave empty to keep it out of folders.',
  folderPathHint:
    'Write the full path, with / between subfolders. If it already exists, both folders are merged.',
  folderRenamed: (name) => `The folder is now “${name}”.`,
  movedTo: (n, folder) =>
    `${n === 1 ? '1 document moved' : `${n} documents moved`} ${
      folder ? `to “${folder}”` : 'out of folders'
    }.`,
  renamedToFit: (n) =>
    n === 1
      ? '1 was renamed because there was another with the same name.'
      : `${n} were renamed because there were others with the same name.`,
  trashed: (n) => (n === 1 ? '1 document moved to trash.' : `${n} documents moved to trash.`),
  listOptions: 'List options',
  orders: {
    modified: 'Sort by last change',
    created: 'Sort by creation date',
    name: 'Sort by name',
  },
  folderTree: 'Group by folder',
  closeFolders: 'Collapse folders',
  openFolders: 'Expand folders',
  selectMany: 'Select several',
  selection: 'Selected documents',
  selected: (n) => `${n} selected`,
  selectAll: 'Select all',
  endSelection: 'Stop selecting',
  tagsHint: 'Separate tags with commas.',
  cannotUndo: 'This cannot be undone.',
  confirmPurge: (name) => `“${name}” and all its versions will be deleted.`,
  confirmEmptyTrash: (n) =>
    n === 1
      ? '1 document and all its versions will be deleted.'
      : `${n} documents and all their versions will be deleted.`,
  confirmAccept: (name) =>
    `“${name}” and all its versions will be deleted, including the changes that were not saved.`,
  documentGone: 'This document no longer exists.',
  themeGone: 'This theme no longer exists.',
  confirmDeleteTheme: (name, used) =>
    `The theme “${name}” will be deleted.${
      used > 0
        ? ` ${used === 1 ? '1 document that uses it' : `${used} documents that use it`} will be shown with “Cuaderno suizo”.`
        : ''
    }`,

  historyHint: (max, days) =>
    `${max} versions are kept per document. Automatic ones last ${days} days.`,
  saveVersion: 'Save version now',
  versionSaved: 'Version saved.',
  versionExists: 'The last version is already the same as the current text.',
  versionRestored: 'Version restored. The previous text is in the history.',
  version: 'Version',
  noVersions: 'There are no versions of this document yet.',
  reasons: {
    manual: 'manual',
    'before-sync': 'before syncing',
    'before-replace': 'before replacing',
    'before-rename': 'before updating links',
    'before-restore': 'before restoring',
    'large-change': 'before a large change',
  },
  changesSince: 'Changes since that version',
  differences: 'Differences',
  noDifferences: 'It is the same as the current text.',
  skippedLines: (n) => (n === 1 ? '1 more line' : `${n} more lines`),
  restoreVersion: 'Restore this version',

  searchFor: 'Search in name, content and tags',
  regex: 'Regular expression',
  matchCase: 'Match case',
  onlyFavorites: 'Only favorites',
  replace: 'Replace',
  replaceWith: 'Replace with',
  replaceHint: 'Only the content changes. A version of each document is saved first.',
  replaceHintRegex:
    'Only the content changes. Use $1 for the first group. A version of each document is saved first.',
  replaceAll: (matches, documents) =>
    `Replace ${matches} in ${documents === 1 ? '1 document' : `${documents} documents`}`,
  replaceIn: (name) => `Replace in ${name}`,
  replaced: (changed, skipped) =>
    `${changed === 1 ? '1 document changed' : `${changed} documents changed`}.${
      skipped > 0 ? ` ${skipped} left alone because they changed in the meantime.` : ''
    }`,
  removedText: (text) => `Removed: ${text}`,
  addedText: (text) => `Added: ${text}`,
  matches: (n) => (n === 1 ? '1 match' : `${n} matches`),
  matchingTags: (tags) => `Tags: ${tags}`,
  showMore: (n) => `Show ${n} more`,
  resultCount: (matches, documents) =>
    documents === 0
      ? 'No results.'
      : `${matches === 1 ? '1 match' : `${matches} matches`} in ${
          documents === 1 ? '1 document' : `${documents} documents`
        }.`,
  onlyFirst: (shown, total) =>
    `Showing ${shown} of ${total} documents. Only the ones shown are replaced.`,
  invalidRegex: 'The regular expression is not valid.',
  searchTimeout: 'The search is taking too long. Try a simpler expression.',

  export: 'Export',
  import: 'Import',
  backupContents:
    'A file with all your documents, images, custom themes, settings and the deletion record.',
  includeHistory: 'Include the version history',
  protectBackup: 'Protect with a password',
  passwordHint:
    'The file is encrypted. The password is not stored anywhere: if you forget it, its contents cannot be recovered.',
  password: 'Password',
  repeatPassword: 'Repeat the password',
  shortPassword: (min) => `The password must have at least ${min} characters.`,
  differentPasswords: 'The passwords do not match.',
  backupPassword: 'Password of this backup',
  unlock: 'Open',
  noBackup: 'You have not made any backup on this device yet.',
  lastBackup: (date) => `Last backup: ${date}.`,
  downloadBackup: 'Download backup',
  importHint: 'Adds what is missing. It does not overwrite or delete anything on this device.',
  markdownZip: 'Everything as Markdown',
  markdownZipHint:
    'A .zip with the documents in their folders and their images, to use them in another program. It does not replace the backup: it leaves out the trash, favorites, tags and themes.',
  downloadZip: 'Download .zip',
  backupFile: 'Backup file',
  backupErrors: {
    'not-a-backup': 'This file is not a Markdown Studio backup.',
    'newer-version': 'This backup comes from a newer version. Update the app.',
    'unreadable-file': 'The file could not be read.',
    'wrong-password': 'The password is wrong or the file is damaged.',
  },
  backupSummary: (date, documents, assets) =>
    `Backup from ${date}, with ${documents === 1 ? '1 document' : `${documents} documents`} and ${
      assets === 1 ? '1 image' : `${assets} images`
    }.`,
  checksumOk: 'The SHA-256 checksum is correct.',
  checksumFailed:
    'The SHA-256 checksum does not match: the file is damaged or someone changed it. The affected documents are imported separately.',
  restoreSettings: 'Apply its settings too',
  importBackup: 'Import backup',
  damagedName: (name) => `${name} (damaged)`,
  report: 'Result',
  backupEmpty: 'The backup had no documents.',
  outcomes: {
    added: (n) => `Added: ${n}`,
    same: (n) => `Already here: ${n}`,
    kept: (n) =>
      `Same text, but a different name, folder, tags or trash state. Kept as they are here: ${n}`,
    conflict: (n) => `With different text on this device. Both are kept: ${n}`,
    recovered: (n) => `Recovered after having been deleted here: ${n}`,
    damaged: (n) => `Damaged, imported separately: ${n}`,
  },
  savedAs: (from, to) => `${from}: saved as ${to}`,
  assetsAdded: (n) => `Images added: ${n}`,
  assetConflicts: (n) => `Different images that were not replaced: ${n}`,
  snapshotsAdded: (n) => `Versions added to the history: ${n}`,
  themesAdded: (n) => `Themes added: ${n}`,
  themeConflicts: (n) => `Themes that differ from the ones on this device. Both are kept: ${n}`,
  unreadable: (n) => `Items that could not be read: ${n}`,

  reminder: 'You have changes without a backup. A backup protects them if the browser data is cleared.',
  backupNow: 'Back up now',
  safariNotice:
    'Safari can delete your documents if you use it for seven days without opening this page. Make backups or turn on Google Drive. Adding it to the Home Screen also prevents this, but it starts empty there: download a backup first and import it.',
  understood: 'Got it',
  snooze: 'Snooze 1 day',
  reminderEnabled: 'Remind me to back up',
  reminderInterval: 'When changes have had no backup for',
  days: (n) => (n === 1 ? '1 day' : `${n} days`),

  renamedFiles: 'With another name, because it already existed',
  skippedFiles: 'Not imported',
  skipReasons: {
    type: 'not a .md file or an image',
    size: 'larger than 10 MB',
    read: 'could not be read',
    image: 'image not supported or larger than 5 MB',
    unused: 'no imported document uses it',
  },

  protectedStorage: 'Protected storage',
  spaceUsed: 'Space used',
  spaceAvailable: 'Maximum space',
  savedVersions: 'Saved versions',
  images: 'Images',
  tombstones: 'Deletion record',
  dataFormat: 'Data format',
  appVersion: 'App version',
  unknown: 'Not available',
  yes: 'Yes',
  no: 'No',
  protectedHint: 'The browser will not delete your documents when space runs low.',
  unprotectedHint:
    'If space runs low, the browser could delete your documents. Make backups often.',
  requestProtection: 'Request protection',
  protectionDenied: 'The browser did not grant it. It usually does after you install or use the app more.',
  offline: 'Offline use',
  offlineReady: 'Ready',
  offlinePending: 'Downloading',
  offlineBasic: 'The basics',
  offlineComplete: 'Everything is stored on this device: the whole app works offline.',
  offlinePartial:
    'Writing, reading and exporting work offline. To save data, diagrams, formulas, code colors and the fonts of other themes are stored when you use them.',
  downloadAll: (megabytes) => `Download everything (${megabytes} MB)`,
  offlineUnavailable: 'Not available',
  activity: 'Activity',
  activityHint: 'Since you opened the app. It only lives in the memory of this tab.',
  metrics: { start: 'Startup', render: 'Rendering', save: 'Saving' },
  timing: (median, p95, n) => `${median} ms, p95 ${p95} ms (${n})`,
  noFailures: 'No failures.',
  failureCount: (n) => (n === 1 ? '1 failure' : `${n} failures`),
  failures: {
    render: 'The preview did not respond',
    save: 'Could not save',
    storage: 'Could not open the storage',
    sync: 'Sync failed',
    network: 'Network failure',
    interface: 'A part of the interface failed',
    unexpected: 'Unexpected error',
  },
  downloadDiagnostics: 'Download diagnostics',
  diagnosticsHint:
    'It includes this data, the browser version and the log. It does not include texts, document names or addresses.',

  a11yKeyboard: 'Keyboard',
  a11yToolbar: 'The arrow keys, Home and End move through the formatting bar.',
  a11ySlash: 'Type / at the start of a line to insert blocks.',
  a11yArrows: 'The arrow keys change the option in the view selector.',
  a11yMenu: 'In menus, the arrow keys change the option and Enter chooses it.',
  a11yShortcuts: (key) =>
    `${key('K')} opens the commands, ${key('P')} a document, ${key('O')} the outline, and ${key('Shift+F')} searches everything.`,
  a11yViews: (key) =>
    `${key('S')} saves now, ${key('E')} switches between editor and preview, and ${key('1')}, ${key('2')} and ${key('3')} change the view. If the browser keeps a shortcut for itself, the action is in the commands.`,
  a11yLinks: (key) =>
    `Type [[ to link another document. ${key('click')} opens the link; with the keyboard, it is in the commands.`,
  a11yEscape: 'Escape closes windows and the menu.',
  a11yDisplay: 'Display',
  a11yMotion: 'Transitions are turned off if your system asks for reduced motion.',
  a11yTheme: "The System theme follows your device's light or dark preference.",

  aboutVersion: (version) => `Version ${version}`,
  aboutPrivacy: 'Your text never leaves this device unless you turn on sync with your Google Drive.',
  aboutLicense: 'Free software under the MIT license.',

  updateReady: 'New version available',
  update: 'Update',
  cannotUpdate: 'Not updated: some text cannot be saved. Download it first.',
  openedCopy: 'A copy was opened. Changes are not saved to the original file.',
};

export const vaultDictionaries: Record<Locale, VaultDictionary> = { es, en };

export const useVaultI18n = (): VaultDictionary => vaultDictionaries[usePreferences().locale];
