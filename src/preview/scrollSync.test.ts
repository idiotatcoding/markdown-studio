import { expect, it } from 'vitest';
import { interpolate } from './scrollSync';

const anchors = [
  { line: 0, top: 0 },
  { line: 10, top: 100 },
  { line: 20, top: 500 },
];

it.each([
  [0, 0],
  [5, 50],
  [10, 100],
  [15, 300],
  [20, 500],
  [99, 500],
  [-1, 0],
])('interpola la línea %d en %d px y al revés', (line, top) => {
  expect(interpolate(anchors, line, 'line', 'top')).toBe(top);
  if (line >= 0 && line <= 20) expect(interpolate(anchors, top, 'top', 'line')).toBe(line);
});
