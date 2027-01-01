import type { CardProgress, DeckProgress, Timestamp } from '../types';

/** Días hasta que vuelve, según las veces seguidas que se ha sabido. */
export const STEPS = [1, 3, 7, 15, 30, 60, 120];

/** Las 0:00 de dentro de `days` días en este dispositivo: vale para todo ese día. */
const startOfDay = (now: Timestamp, days: number): Timestamp => {
  const date = new Date(now);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days).getTime();
};

/** Días desde hoy. Se redondea porque el cambio de hora deja días de 23 y de 25 horas. */
export const daysUntil = (due: Timestamp, now: Timestamp): number =>
  Math.max(0, Math.round((startOfDay(due, 0) - startOfDay(now, 0)) / 86_400_000));

export function grade(previous: CardProgress | undefined, known: boolean, now: Timestamp): CardProgress {
  if (!known) return { step: 0, due: startOfDay(now, 0), last: now };
  // Repasada antes de tiempo: saberla tan pronto no demuestra que se recuerde más días.
  if (previous && previous.due > now) return { ...previous, last: now };
  const step = Math.min((previous?.step ?? 0) + 1, STEPS.length);
  return { step, due: startOfDay(now, STEPS[step - 1] ?? 1), last: now };
}

/** Las que tocan: primero las que más llevan esperando y al final las nuevas, como en el texto. */
export function dueCards(keys: readonly string[], progress: DeckProgress, now: Timestamp): number[] {
  const due = (index: number) => progress[keys[index] ?? '']?.due ?? Infinity;
  return keys
    .map((_key, index) => index)
    .filter((index) => due(index) === Infinity || due(index) <= now)
    .sort((a, b) => (due(a) === due(b) ? a - b : due(a) - due(b)));
}

/** `due`: las empezadas que vuelven a tocar. `new`: las que no se han repasado nunca. */
export const pickCards = (
  keys: readonly string[],
  progress: DeckProgress,
  now: Timestamp,
  only: 'due' | 'new',
): number[] =>
  dueCards(keys, progress, now).filter(
    (index) => (progress[keys[index] ?? ''] !== undefined) === (only === 'due'),
  );

/** La primera que volverá a tocar, si no queda ninguna para hoy. */
export const nextDue = (keys: readonly string[], progress: DeckProgress): Timestamp =>
  Math.min(...keys.map((key) => progress[key]?.due ?? Infinity));
