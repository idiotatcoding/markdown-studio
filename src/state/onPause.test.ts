import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { onPause } from './onPause';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

it('con un texto corto no espera, pero agrupa los avisos de la misma tarea', () => {
  const work = vi.fn();
  const { run } = onPause(work, () => 100);
  run();
  run();
  expect(work).not.toHaveBeenCalled();
  vi.advanceTimersByTime(0);
  expect(work).toHaveBeenCalledTimes(1);
});

it('con un texto largo espera a una pausa, como mucho un segundo', () => {
  const work = vi.fn();
  const { run } = onPause(work, () => 100_000);
  run();
  vi.advanceTimersByTime(199);
  expect(work).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(work).toHaveBeenCalledTimes(1);
  for (let n = 0; n < 11; n++) {
    run();
    vi.advanceTimersByTime(100);
  }
  expect(work).toHaveBeenCalledTimes(2);
});

it('no hace nada después de pararlo', () => {
  const work = vi.fn();
  const { run, stop } = onPause(work, () => 0);
  run();
  stop();
  vi.advanceTimersByTime(1000);
  expect(work).not.toHaveBeenCalled();
});
