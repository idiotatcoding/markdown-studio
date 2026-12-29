export interface DiffLine {
  kind: 'same' | 'added' | 'removed';
  text: string;
}

/** Por encima, el cálculo gasta demasiada memoria y se muestra el tramo entero como sustituido. */
const MAX_EDITS = 1000;

const line = (kind: DiffLine['kind']) => (text: string): DiffLine => ({ kind, text });

/** Diferencia por líneas con el algoritmo de Myers. */
export function diffLines(before: string, after: string): DiffLine[] {
  const a = before.split('\n');
  const b = after.split('\n');
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let end = 0;
  while (end < a.length - start && end < b.length - start && a.at(-1 - end) === b.at(-1 - end)) {
    end++;
  }
  return [
    ...a.slice(0, start).map(line('same')),
    ...diffMiddle(a.slice(start, a.length - end), b.slice(start, b.length - end)),
    ...a.slice(a.length - end).map(line('same')),
  ];
}

function diffMiddle(a: string[], b: string[]): DiffLine[] {
  const replaced = () => [...a.map(line('removed')), ...b.map(line('added'))];
  if (a.length === 0 || b.length === 0) return replaced();
  const limit = Math.min(MAX_EDITS, a.length + b.length);
  const furthest = new Int32Array(2 * limit + 3);
  const at = (k: number) => furthest[k + limit + 1] ?? 0;
  /** ¿Se llega antes a la diagonal `k` añadiendo una línea que quitándola? */
  const down = (k: number, edits: number, read: (k: number) => number) =>
    k === -edits || (k !== edits && read(k - 1) < read(k + 1));
  const history: Int32Array[] = [];

  for (let edits = 0; edits <= limit; edits++) {
    // Solo hacen falta las diagonales que se han podido alcanzar.
    history.push(furthest.slice(limit + 1 - edits - 1, limit + 1 + edits + 2));
    for (let k = -edits; k <= edits; k += 2) {
      let x = down(k, edits, at) ? at(k + 1) : at(k - 1) + 1;
      while (x < a.length && x - k < b.length && a[x] === b[x - k]) x++;
      furthest[k + limit + 1] = x;
      if (x >= a.length && x - k >= b.length) return backtrack(edits);
    }
  }
  return replaced();

  function backtrack(total: number): DiffLine[] {
    const lines: DiffLine[] = [];
    let x = a.length;
    let y = b.length;
    for (let edits = total; edits > 0; edits--) {
      const saved = history[edits];
      const read = (k: number) => saved?.[k + edits + 1] ?? 0;
      const k = x - y;
      const added = down(k, edits, read);
      const previousX = read(added ? k + 1 : k - 1);
      const previousY = previousX - (added ? k + 1 : k - 1);
      const afterEdit = added ? previousX : previousX + 1;
      while (x > afterEdit) {
        lines.push(line('same')(a[--x] ?? ''));
        y--;
      }
      if (added) lines.push(line('added')(b[y - 1] ?? ''));
      else lines.push(line('removed')(a[x - 1] ?? ''));
      x = previousX;
      y = previousY;
    }
    while (x > 0) lines.push(line('same')(a[--x] ?? ''));
    return lines.reverse();
  }
}

/** Deja `context` líneas iguales alrededor de cada cambio. Un número son las líneas omitidas. */
export function collapse(lines: DiffLine[], context = 3): (DiffLine | number)[] {
  const keep = new Uint8Array(lines.length);
  lines.forEach(({ kind }, index) => {
    if (kind !== 'same') keep.fill(1, Math.max(0, index - context), index + context + 1);
  });
  const result: (DiffLine | number)[] = [];
  lines.forEach((entry, index) => {
    const last = result.at(-1);
    if (keep[index]) result.push(entry);
    else if (typeof last === 'number') result[result.length - 1] = last + 1;
    else result.push(1);
  });
  return result;
}
