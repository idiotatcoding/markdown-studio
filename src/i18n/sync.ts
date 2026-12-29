import { usePreferences } from '../state/preferences';
import type { Locale } from '../types';

/** Textos de la sincronización con Google Drive, que se descargan al usarla. */
const es = {
  title: 'Sincronización con Google Drive',
  intro:
    'Opcional. Guarda una copia de tus documentos, sus imágenes y tus temas en una carpeta de tu Google Drive, y los mantiene iguales en todos tus dispositivos.',
  enable: 'Activar la sincronización',
  guide: 'Cómo conseguir el identificador de cliente (5 pasos)',
  steps: [
    'Entra en la consola de Google Cloud y crea un proyecto.',
    'En «APIs y servicios», busca Google Drive API y habilítala.',
    'Configura la pantalla de consentimiento de OAuth para usuarios externos y añade tu cuenta como usuario de prueba.',
    'En «Clientes», crea uno de tipo «Aplicación web» y añade este origen de JavaScript autorizado:',
    'Copia el identificador de cliente, pégalo aquí debajo y guarda.',
  ],
  openConsole: 'Abrir la consola de Google Cloud',
  clientId: 'Identificador de cliente',
  clientIdHint: 'Termina en .apps.googleusercontent.com. No es una contraseña.',
  clientIdInvalid: 'Debe terminar en .apps.googleusercontent.com.',
  folderName: 'Carpeta de Drive',
  autoSync: 'Sincronizar cada 5 minutos',
  save: 'Guardar',
  saved: 'Ajustes de sincronización guardados.',
  connect: 'Conectar con Google',
  reconnect: 'Volver a conectar',
  expiredNotice: 'La sincronización con Google Drive está en pausa: su permiso ha caducado.',
  syncNow: 'Sincronizar ahora',
  disconnect: 'Desconectar',
  disconnected: 'Desconectado. Tus documentos siguen aquí y en Drive.',
  notRevoked:
    'Desconectado, pero Google no ha confirmado que retire el permiso. Puedes hacerlo en los ajustes de tu cuenta de Google.',
  connectErrors: {
    popup: 'El navegador ha bloqueado la ventana de Google. Permítela y vuelve a intentarlo.',
    closed: 'Se cerró la ventana de Google antes de terminar.',
    denied: 'Google no ha dado permiso para guardar archivos en Drive.',
    network: 'No se ha podido cargar el acceso de Google. Comprueba la conexión.',
  },
  status: {
    disconnected: 'Sin conectar.',
    idle: 'Conectado.',
    starting: 'Sincronizando.',
    tokenExpired: 'En pausa: Google pide volver a conectar.',
    offline: 'En pausa: no hay conexión.',
  },
  syncing: (done: number, total: number) => `Sincronizando ${done} de ${total}.`,
  errors: {
    network: 'Google Drive no responde. Se volverá a intentar.',
    quota: 'No queda espacio en Google Drive.',
    denied: 'Google Drive ha rechazado la operación. Comprueba que la API esté habilitada.',
    unexpected: 'La sincronización ha fallado. Se volverá a intentar.',
  },
  failed: (n: number) =>
    n === 1
      ? '1 elemento no se ha podido sincronizar. Se volverá a intentar.'
      : `${n} elementos no se han podido sincronizar. Se volverá a intentar.`,
  lastSync: (date: string) => `Última sincronización: ${date}.`,
  neverSynced: 'Todavía no se ha sincronizado.',
  limits: 'Qué debes saber',
  limitList: [
    'La aplicación solo ve los archivos que ella misma crea. Los que añadas a mano a la carpeta no aparecen aquí: impórtalos.',
    'El permiso de Google dura cerca de una hora. Al caducar, la sincronización automática se detiene hasta que vuelvas a conectar.',
    'Un borrado definitivo llega a cada dispositivo cuando vuelve a sincronizar. Hasta entonces conserva su copia.',
    'Drive guarda 30 días en su papelera los archivos borrados. Para recuperar uno, restáuralo en Drive, descárgalo e impórtalo aquí.',
    'Las imágenes se sincronizan si algún documento las usa. Las que llevan 30 días sin uso se retiran de Drive.',
    'Si un tema propio cambia en dos dispositivos a la vez, se conservan los dos.',
  ],
  privacy:
    'Los documentos, las imágenes y los temas van directamente de este navegador a tu Google Drive, sin pasar por ningún otro servidor. El permiso solo alcanza a los archivos de esta aplicación y se guarda en esta pestaña.',

  conflicts: 'Conflictos por resolver',
  resolve: (name: string) => `Resolver: ${name}`,
  versionIntro:
    'El texto cambió en este dispositivo y en otro. Elige con cuál te quedas; el otro se guarda en el historial.',
  local: 'En este dispositivo',
  remote: 'En Google Drive',
  modified: (date: string) => `Modificado: ${date}`,
  comparison: 'Diferencias de Drive respecto a este dispositivo',
  keepLocal: 'Conservar el de este dispositivo',
  keepRemote: 'Conservar el de Drive',
  duplicate: 'Conservar los dos',
  deletionIntro: (name: string) =>
    `«${name}» se borró de forma definitiva, pero hay cambios que no se tuvieron en cuenta al borrarlo. Puedes conservarlo como un documento nuevo o aceptar el borrado.`,
  onlyInDrive: 'Aquí no queda ninguna copia: la versión posterior está solo en Drive.',
  resolved: 'Este conflicto ya está resuelto.',
  needsDrive: 'Para conservarlo hay que descargar la versión de Drive. Conéctate y vuelve a intentarlo.',
  removedElsewhere: (names: string[]) =>
    names.length === 1
      ? `«${names[0] ?? ''}» se borró en otro dispositivo.`
      : `${names.length} documentos se borraron en otro dispositivo.`,
};

export type SyncDictionary = typeof es;

const en: SyncDictionary = {
  title: 'Google Drive sync',
  intro:
    'Optional. Keeps a copy of your documents, their images and your themes in a folder of your Google Drive, and the same on all your devices.',
  enable: 'Turn on sync',
  guide: 'How to get the client ID (5 steps)',
  steps: [
    'Open the Google Cloud console and create a project.',
    'Under “APIs & Services”, find Google Drive API and enable it.',
    'Set up the OAuth consent screen for external users and add your account as a test user.',
    'Under “Clients”, create one of type “Web application” and add this authorized JavaScript origin:',
    'Copy the client ID, paste it below and save.',
  ],
  openConsole: 'Open the Google Cloud console',
  clientId: 'Client ID',
  clientIdHint: 'It ends in .apps.googleusercontent.com. It is not a password.',
  clientIdInvalid: 'It must end in .apps.googleusercontent.com.',
  folderName: 'Drive folder',
  autoSync: 'Sync every 5 minutes',
  save: 'Save',
  saved: 'Sync settings saved.',
  connect: 'Connect to Google',
  reconnect: 'Connect again',
  expiredNotice: 'Google Drive sync is paused: its permission has expired.',
  syncNow: 'Sync now',
  disconnect: 'Disconnect',
  disconnected: 'Disconnected. Your documents are still here and in Drive.',
  notRevoked:
    'Disconnected, but Google did not confirm that the permission was removed. You can remove it in your Google account settings.',
  connectErrors: {
    popup: 'The browser blocked the Google window. Allow it and try again.',
    closed: 'The Google window was closed before finishing.',
    denied: 'Google did not grant permission to save files in Drive.',
    network: 'Google sign-in could not be loaded. Check your connection.',
  },
  status: {
    disconnected: 'Not connected.',
    idle: 'Connected.',
    starting: 'Syncing.',
    tokenExpired: 'Paused: Google asks you to connect again.',
    offline: 'Paused: there is no connection.',
  },
  syncing: (done, total) => `Syncing ${done} of ${total}.`,
  errors: {
    network: 'Google Drive is not responding. It will be tried again.',
    quota: 'There is no space left in Google Drive.',
    denied: 'Google Drive rejected the operation. Check that the API is enabled.',
    unexpected: 'Sync failed. It will be tried again.',
  },
  failed: (n) =>
    n === 1
      ? '1 item could not be synced. It will be tried again.'
      : `${n} items could not be synced. They will be tried again.`,
  lastSync: (date) => `Last sync: ${date}.`,
  neverSynced: 'Not synced yet.',
  limits: 'What you should know',
  limitList: [
    'The app only sees the files it creates. Files you add to the folder by hand do not show up here: import them.',
    'The Google permission lasts about an hour. When it expires, automatic sync stops until you connect again.',
    'A permanent deletion reaches each device the next time it syncs. Until then, the device keeps its copy.',
    'Drive keeps deleted files in its trash for 30 days. To recover one, restore it in Drive, download it and import it here.',
    'Images are synced if a document uses them. Those unused for 30 days are removed from Drive.',
    'If a custom theme changes on two devices at once, both are kept.',
  ],
  privacy:
    'Your documents, images and themes go straight from this browser to your Google Drive, without passing through any other server. The permission only covers the files of this app and is kept in this tab.',

  conflicts: 'Conflicts to resolve',
  resolve: (name) => `Resolve: ${name}`,
  versionIntro:
    'The text changed on this device and on another one. Choose which one to keep; the other is saved in the history.',
  local: 'On this device',
  remote: 'In Google Drive',
  modified: (date) => `Modified: ${date}`,
  comparison: 'Differences in Drive compared with this device',
  keepLocal: 'Keep the one on this device',
  keepRemote: 'Keep the one in Drive',
  duplicate: 'Keep both',
  deletionIntro: (name) =>
    `“${name}” was permanently deleted, but there are changes that were not taken into account. You can keep it as a new document or accept the deletion.`,
  onlyInDrive: 'There is no copy left here: the later version is only in Drive.',
  resolved: 'This conflict is already resolved.',
  needsDrive: 'To keep it, the version in Drive has to be downloaded. Connect and try again.',
  removedElsewhere: (names) =>
    names.length === 1
      ? `“${names[0] ?? ''}” was deleted on another device.`
      : `${names.length} documents were deleted on another device.`,
};

export const syncDictionaries: Record<Locale, SyncDictionary> = { es, en };

export const useSyncI18n = (): SyncDictionary => syncDictionaries[usePreferences().locale];
