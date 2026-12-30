import { describe, expect, it } from 'vitest';
import type { DeckProgress } from '../types';
import { daysUntil, dueCards, grade, nextDue, STEPS } from './schedule';

const at = (day: number, hour = 12) => new Date(2026, 9, day, hour).getTime();
const midnight = (day: number) => at(day, 0);

describe('cuándo vuelve una tarjeta', () => {
  it('cada vez que se sabe tarda más, hasta un máximo', () => {
    let card = grade(undefined, true, at(1, 23));
    expect(card).toEqual({ step: 1, due: midnight(2), last: at(1, 23) });
    const waits = STEPS.concat(STEPS.at(-1) ?? 0).slice(1);
    for (const wait of waits) {
      const now = card.due + 1000;
      card = grade(card, true, now);
      // También al pasar por el cambio de hora.
      expect(daysUntil(card.due, now)).toBe(wait);
      expect(new Date(card.due).getHours()).toBe(0);
    }
    expect(card.step).toBe(STEPS.length);
  });

  it('una fallada toca ese mismo día y empieza de nuevo', () => {
    const failed = grade({ step: 4, due: midnight(5), last: at(1) }, false, at(5));
    expect(failed).toEqual({ step: 0, due: midnight(5), last: at(5) });
    expect(grade(failed, true, at(5))).toMatchObject({ step: 1, due: midnight(6) });
  });

  it('saberla antes de tiempo no la aleja más, y fallarla sí la acerca', () => {
    const card = { step: 3, due: midnight(9), last: at(2) };
    expect(grade(card, true, at(4))).toEqual({ ...card, last: at(4) });
    expect(grade(card, false, at(4)).due).toBe(midnight(4));
  });
});

it('tocan las que más llevan esperando y después las nuevas, en su orden', () => {
  const progress: DeckProgress = {
    b: { step: 1, due: midnight(4), last: at(3) },
    c: { step: 2, due: midnight(2), last: at(1) },
    d: { step: 1, due: midnight(6), last: at(5, 1) },
  };
  const keys = ['a', 'b', 'c', 'd', 'e'];
  expect(dueCards(keys, progress, at(5))).toEqual([2, 1, 0, 4]);
  expect(daysUntil(nextDue(['d'], progress), at(5, 23))).toBe(1);
});
