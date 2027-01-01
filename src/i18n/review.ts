import { usePreferences } from '../state/preferences';
import type { Locale } from '../types';

/** Textos de las tarjetas de repaso, que se descargan con la vista previa. */
const es = {
  review: 'Repasar',
  reviewCards: 'Repasar las tarjetas',
  cards: (n: number) => (n === 1 ? '1 tarjeta de repaso' : `${n} tarjetas de repaso`),
  preparing: 'Preparando las tarjetas',
  failed: 'No se han podido preparar las tarjetas. Tu documento no ha cambiado.',
  notSaved: 'No se puede guardar tu progreso en este dispositivo. Puedes seguir repasando.',
  none: 'Este documento no tiene tarjetas. Escribe una en su propia línea, con dos veces dos puntos entre espacios:',
  example: '¿Capital de Francia? :: París',
  question: 'Pregunta',
  answer: 'Respuesta',
  left: (n: number) => (n === 1 ? 'Queda 1' : `Quedan ${n}`),
  show: 'Ver la respuesta',
  unknown: 'No la sabía',
  known: 'La sabía',
  again: 'sale otra vez hoy',
  returns: (days: number) => (days <= 1 ? 'vuelve mañana' : `vuelve en ${days} días`),
  finish: 'Terminar',
  close: 'Cerrar',
  done: 'Repaso terminado',
  result: (known: number, total: number) =>
    total === 1
      ? known === 1
        ? 'Has sabido la tarjeta a la primera.'
        : 'No has sabido la tarjeta a la primera.'
      : `Has sabido ${known} de ${total} a la primera.`,
  nothingToday: 'Hoy no toca ninguna',
  next: (days: number) =>
    days <= 1 ? 'Mañana hay tarjetas que repasar.' : `Las próximas tocan en ${days} días.`,
  reviewAll: 'Repasarlas todas',
  skipped: (names: string) => `No se han podido preparar las tarjetas de: ${names}.`,
  searching: 'Buscando tarjetas en tus documentos',
  todayFailed: 'No se han podido leer tus tarjetas. Cierra esta ventana y vuelve a abrirla.',
  noCards: 'Ningún documento tiene tarjetas. Escribe una en su propia línea, con dos veces dos puntos entre espacios:',
  dueToday: (n: number, decks: number) =>
    `${n === 1 ? 'Toca 1 tarjeta' : `Tocan ${n} tarjetas`} de ${decks === 1 ? '1 documento' : `${decks} documentos`}.`,
  reviewDue: (n: number) => (n === 1 ? 'Repasar 1 tarjeta' : `Repasar las ${n}`),
  notStarted: 'Sin empezar',
  notStartedHint: 'Las que repases por primera vez volverán a salir aquí cuando toque.',
  due: (n: number) => (n === 1 ? '1 para hoy' : `${n} para hoy`),
  fresh: (n: number) => (n === 1 ? '1 nueva' : `${n} nuevas`),
  exam: 'Examen de prueba',
  examHint: 'Una hoja para imprimir, con preguntas sacadas de tus tarjetas y sus soluciones.',
  examTitle: 'Título',
  questionCount: 'Número de preguntas',
  countHint: (n: number) =>
    `Hay ${n === 1 ? '1 tarjeta' : `${n} tarjetas`} en lo que has elegido. Cada vez salen al azar y en otro orden.`,
  withSolutions: 'Añadir una hoja con las soluciones',
  printExam: 'Imprimir o guardar en PDF',
  chooseDocument: 'Elige al menos un documento.',
  examFailed: 'No se ha podido preparar el examen. Inténtalo otra vez.',
  studentName: 'Nombre:',
  date: 'Fecha:',
  solutionsOf: (title: string) => `Soluciones: ${title}`,
  coverPreparing: 'Preparando el documento',
  coverFailed: 'No se ha podido preparar el documento. No ha cambiado nada en él.',
  noBold: 'Este documento no tiene nada en negrita. Pon entre dos asteriscos lo que quieras recordar:',
  boldExample: 'La capital de Francia es **París**.',
  covered: (n: number, total: number) => `Tapada, ${n} de ${total}`,
  uncovered: (n: number, total: number, text: string) => `${n} de ${total}: ${text}`,
  allUncovered: 'Todo destapado',
  uncoverNext: 'Destapar la siguiente',
  uncoverAll: 'Destapar todas',
  coverAll: 'Tapar todas',
};

export type ReviewDictionary = typeof es;

const en: ReviewDictionary = {
  review: 'Review',
  reviewCards: 'Review the flashcards',
  cards: (n) => (n === 1 ? '1 flashcard' : `${n} flashcards`),
  preparing: 'Preparing the flashcards',
  failed: 'The flashcards could not be prepared. Your document has not changed.',
  notSaved: 'Your progress cannot be saved on this device. You can keep reviewing.',
  none: 'This document has no flashcards. Write one on its own line, with a double colon between spaces:',
  example: 'Capital of France? :: Paris',
  question: 'Question',
  answer: 'Answer',
  left: (n) => `${n} left`,
  show: 'Show the answer',
  unknown: 'I did not know it',
  known: 'I knew it',
  again: 'comes back today',
  returns: (days) => (days <= 1 ? 'comes back tomorrow' : `comes back in ${days} days`),
  finish: 'Finish',
  close: 'Close',
  done: 'Review finished',
  result: (known, total) =>
    total === 1
      ? known === 1
        ? 'You knew the card the first time.'
        : 'You did not know the card the first time.'
      : `You knew ${known} of ${total} the first time.`,
  nothingToday: 'Nothing to review today',
  next: (days) =>
    days <= 1 ? 'There are cards to review tomorrow.' : `The next ones are due in ${days} days.`,
  reviewAll: 'Review them all',
  skipped: (names) => `The flashcards of these documents could not be prepared: ${names}.`,
  searching: 'Looking for flashcards in your documents',
  todayFailed: 'Your flashcards could not be read. Close this window and open it again.',
  noCards: 'None of your documents has flashcards. Write one on its own line, with a double colon between spaces:',
  dueToday: (n, decks) =>
    `${n === 1 ? '1 flashcard is' : `${n} flashcards are`} due, from ${decks === 1 ? '1 document' : `${decks} documents`}.`,
  reviewDue: (n) => (n === 1 ? 'Review 1 flashcard' : `Review all ${n}`),
  notStarted: 'Not started',
  notStartedHint: 'The ones you review for the first time will show up here when they are due.',
  due: (n) => `${n} due`,
  fresh: (n) => `${n} new`,
  exam: 'Practice test',
  examHint: 'A sheet to print, with questions taken from your flashcards, and their answers.',
  examTitle: 'Title',
  questionCount: 'Number of questions',
  countHint: (n) =>
    `There ${n === 1 ? 'is 1 flashcard' : `are ${n} flashcards`} in your selection. Each time they are picked at random and in a different order.`,
  withSolutions: 'Add a sheet with the answers',
  printExam: 'Print or save as PDF',
  chooseDocument: 'Choose at least one document.',
  examFailed: 'The test could not be prepared. Try again.',
  studentName: 'Name:',
  date: 'Date:',
  solutionsOf: (title) => `Answers: ${title}`,
  coverPreparing: 'Preparing the document',
  coverFailed: 'The document could not be prepared. Nothing in it has changed.',
  noBold: 'This document has nothing in bold. Put what you want to remember between double asterisks:',
  boldExample: 'The capital of France is **Paris**.',
  covered: (n, total) => `Covered, ${n} of ${total}`,
  uncovered: (n, total, text) => `${n} of ${total}: ${text}`,
  allUncovered: 'Everything uncovered',
  uncoverNext: 'Uncover the next one',
  uncoverAll: 'Uncover all',
  coverAll: 'Cover all',
};

export const reviewDictionaries: Record<Locale, ReviewDictionary> = { es, en };

export const useReviewI18n = (): ReviewDictionary => reviewDictionaries[usePreferences().locale];
