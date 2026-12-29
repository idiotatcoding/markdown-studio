import { describe, expect, it } from 'vitest';
import { keyBlocks, MOUNT_STEP, nextToMount } from './blocks';

const rendered = (count: number, text = 'p') =>
  Array.from({ length: count }, (_, line) => ({ unsafeHtml: `${text}${line}`, line }));

describe('montaje por partes', () => {
  it('añade los bloques nuevos en orden hasta que están todos', () => {
    const all = keyBlocks([], rendered(MOUNT_STEP * 2 + 5));
    const first = nextToMount(all, []);
    expect(first).toEqual(all.slice(0, MOUNT_STEP));
    const second = nextToMount(all, first);
    expect(second).toEqual(all.slice(0, MOUNT_STEP * 2));
    expect(nextToMount(all, second)).toBe(all);
  });

  it('un cambio en un documento ya montado se ve entero a la primera', () => {
    const all = keyBlocks([], rendered(MOUNT_STEP * 3));
    const edited = rendered(MOUNT_STEP * 3).with(200, { unsafeHtml: 'otro', line: 200 });
    const next = keyBlocks(all, edited);
    expect(nextToMount(next, all)).toBe(next);
  });
});
