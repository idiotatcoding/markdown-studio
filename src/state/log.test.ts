import { beforeEach, expect, it } from 'vitest';
import { clearLog, logFailure, logMetric, readLog } from './log';

beforeEach(clearLog);

it('conserva lo más reciente y los fallos no se pierden entre las métricas', () => {
  logFailure('network');
  for (let n = 0; n < 500; n++) logMetric('render', n);
  const log = readLog();
  expect(log).toHaveLength(201);
  expect(log).toContainEqual(expect.objectContaining({ kind: 'failure', name: 'network' }));
  expect(log).toContainEqual(expect.objectContaining({ ms: 499 }));
  expect(log).not.toContainEqual(expect.objectContaining({ ms: 299 }));
});

it('nunca guarda el mensaje ni un nombre de error que pueda llevar datos', () => {
  logFailure('save', new DOMException('texto secreto', 'QuotaExceededError'));
  logFailure('unexpected', new TypeError('https://example.com/?token=abc'));
  logFailure('unexpected', Object.assign(new Error('x'), { name: 'mi documento privado' }));
  logFailure('unexpected', 'texto secreto');
  expect(readLog().map((entry) => ('error' in entry ? entry.error : null))).toEqual([
    'QuotaExceededError',
    'TypeError',
    null,
    null,
  ]);
  expect(JSON.stringify(readLog())).not.toMatch(/secreto|token|privado/);
});
