import { usePreferences } from '../state/preferences';
import type { Locale } from '../types';

/** Textos de compartir con un enlace, que se descargan al usarlo. */
const es = {
  linkTitle: 'Compartir con un enlace',
  linkHint: 'Para repartir un ejercicio: cada persona que lo abre guarda su copia.',
  receivedTitle: 'Documento compartido',

  explanation:
    'El enlace lleva dentro el documento tal como está ahora. Quien lo abra guarda su propia copia: no verá lo que cambies después, ni tú lo que escriba.',
  link: 'Enlace',
  copyLink: 'Copiar enlace',
  linkCopied: 'Enlace copiado.',
  share: 'Compartir',
  privacy:
    'Quien tenga el enlace puede leer el documento. La web en la que está la aplicación no recibe el texto.',
  images: (n: number) =>
    n === 1
      ? 'La imagen de este documento no cabe en el enlace. Para enviarla, exporta el documento con sus imágenes.'
      : `Las ${n} imágenes de este documento no caben en el enlace. Para enviarlas, exporta el documento con sus imágenes.`,
  customTheme: 'Tu tema propio no va en el enlace: la copia se verá con el tema «Cuaderno suizo».',
  long: (characters: string) =>
    `Es un enlace largo, de ${characters} caracteres, y algunas aplicaciones los cortan. Pruébalo antes de repartirlo o envía el archivo.`,
  tooLong: 'El documento es demasiado largo para ir en un enlace. Envíalo como archivo.',
  exportFile: 'Exportar un archivo',
  empty: 'El documento está vacío: escribe algo para compartirlo.',
  failed: 'No se ha podido crear el enlace. Tu documento no ha cambiado.',
  qr: 'Código QR del enlace',
  qrHint: 'Proyéctalo en clase para que lo abran con la cámara del móvil.',
  qrLarge: 'Ver el código en grande',
  noQr: 'Con menos texto habría también un código QR.',

  received: (name: string, words: string) => `Te han enviado «${name}», de ${words}.`,
  receivedHint:
    'Tu copia se guarda en este navegador. Lo que escribas en ella no lo ve quien te la ha enviado.',
  saveCopy: 'Guardar mi copia',
  alreadyHere: (name: string) => `Ya guardaste una copia: «${name}».`,
  openMine: 'Abrir mi copia',
  saveAnother: 'Guardar otra copia',
  saveFailed: 'No se ha podido guardar la copia. Comprueba que queda espacio y vuelve a intentarlo.',
  broken:
    'Este enlace está incompleto y no se puede abrir. Suele pasar cuando una aplicación corta los enlaces largos: pide que te lo envíen otra vez o que te manden el archivo.',
};

export type ShareDictionary = typeof es;

const en: ShareDictionary = {
  linkTitle: 'Share with a link',
  linkHint: 'To hand out an exercise: everyone who opens it saves their own copy.',
  receivedTitle: 'Shared document',

  explanation:
    'The link carries the document as it is now. Whoever opens it saves their own copy: they will not see your later changes, nor will you see what they write.',
  link: 'Link',
  copyLink: 'Copy link',
  linkCopied: 'Link copied.',
  share: 'Share',
  privacy:
    'Anyone with the link can read the document. The website that hosts the app does not receive the text.',
  images: (n) =>
    n === 1
      ? 'The image in this document does not fit in the link. To send it, export the document with its images.'
      : `The ${n} images in this document do not fit in the link. To send them, export the document with its images.`,
  customTheme: 'Your custom theme is not in the link: the copy will use the theme “Cuaderno suizo”.',
  long: (characters) =>
    `This is a long link, ${characters} characters, and some apps cut them short. Try it before handing it out, or send the file.`,
  tooLong: 'The document is too long to fit in a link. Send it as a file.',
  exportFile: 'Export a file',
  empty: 'The document is empty: write something to share it.',
  failed: 'The link could not be created. Your document has not changed.',
  qr: 'QR code of the link',
  qrHint: 'Show it on the class screen so they can open it with their phone camera.',
  qrLarge: 'Show the code full screen',
  noQr: 'With less text there would be a QR code too.',

  received: (name, words) => `You have been sent “${name}”, ${words} long.`,
  receivedHint:
    'Your copy is saved in this browser. Whoever sent it does not see what you write in it.',
  saveCopy: 'Save my copy',
  alreadyHere: (name) => `You already saved a copy: “${name}”.`,
  openMine: 'Open my copy',
  saveAnother: 'Save another copy',
  saveFailed: 'The copy could not be saved. Check that there is space left and try again.',
  broken:
    'This link is incomplete and cannot be opened. It usually happens when an app cuts long links short: ask for it again, or for the file.',
};

const dictionaries: Record<Locale, ShareDictionary> = { es, en };

export const useShareI18n = (): ShareDictionary => dictionaries[usePreferences().locale];
