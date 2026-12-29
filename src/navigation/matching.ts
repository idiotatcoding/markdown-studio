export interface Option {
  label: string;
  /** Segundo texto en el que también se busca, como la carpeta. */
  detail?: string;
  keys?: string;
  /** Sangría, desde 0. */
  depth?: number;
  run: () => unknown;
}

/** Sin tildes ni mayúsculas. */
const plain = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Con todas las palabras escritas. Primero, lo que empieza por ellas; después, en su orden. */
export function matching(options: readonly Option[], query: string): Option[] {
  const words = plain(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [...options];
  const text = words.join(' ');
  const rank = (label: string) => {
    if (label.startsWith(text)) return 0;
    if (label.includes(` ${text}`)) return 1;
    return label.includes(text) ? 2 : 3;
  };
  return options
    .map((option) => ({ option, label: plain(option.label), all: plain(`${option.label} ${option.detail ?? ''}`) }))
    .filter(({ all }) => words.every((word) => all.includes(word)))
    .sort((a, b) => rank(a.label) - rank(b.label))
    .map(({ option }) => option);
}
