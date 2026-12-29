import type { MarkdownDocument, Sha256 } from '../types';

export const CONTEXT = 30;
/** Más coincidencias no caben en pantalla ni ayudan a decidir. */
export const MAX_FRAGMENTS = 50;

export interface SearchQuery {
  text: string;
  regex: boolean;
  matchCase: boolean;
  favorites: boolean;
  /** null si solo se busca. */
  replacement: string | null;
}

export type SearchableDocument = Pick<
  MarkdownDocument,
  'id' | 'nombre' | 'contenido' | 'etiquetas' | 'favorito' | 'contentHash'
>;

export interface Fragment {
  before: string;
  match: string;
  after: string;
  /** Lo que quedaría en lugar de `match`. */
  replacement: string | null;
  from: number;
  to: number;
}

export interface SearchResult {
  id: string;
  /** Coincidencias en el contenido. Puede haber más que fragmentos. */
  count: number;
  fragments: Fragment[];
  inName: boolean;
  tags: string[];
  /** Texto completo tras reemplazar, y versión del documento de la que sale. */
  replaced: string | null;
  base: Sha256;
}

/** Lanza `SyntaxError` si la expresión no es válida. */
export function compile({ text, regex, matchCase }: SearchQuery): RegExp {
  const source = regex ? text : text.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&');
  return new RegExp(source, matchCase ? 'gmu' : 'gimu');
}

/** `$1`, `$<nombre>`, `$&` y `$$`, como en `String.prototype.replace`. */
export function expand(template: string, match: RegExpExecArray): string {
  return template.replace(/\$(?:([$&])|(\d{1,2})|<([^>]*)>)/g, (whole, symbol, index, name) => {
    if (symbol === '$') return '$';
    if (symbol === '&') return match[0];
    if (name !== undefined) return match.groups ? (match.groups[name as string] ?? '') : whole;
    const group = Number(index);
    return group > 0 && group < match.length ? (match[group] ?? '') : whole;
  });
}

function searchDocument(
  doc: SearchableDocument,
  query: SearchQuery,
  pattern: RegExp,
): SearchResult | null {
  const { contenido } = doc;
  const fragments: Fragment[] = [];
  const pieces: string[] = [];
  let count = 0;
  let end = 0;
  for (const match of contenido.matchAll(pattern)) {
    if (match[0] === '') continue; // `a*` coincide con la nada en cada posición.
    count++;
    const from = match.index;
    const to = from + match[0].length;
    let replacement: string | null = null;
    if (query.replacement !== null) {
      replacement = query.regex ? expand(query.replacement, match) : query.replacement;
      pieces.push(contenido.slice(end, from), replacement);
      end = to;
    }
    if (fragments.length < MAX_FRAGMENTS) {
      fragments.push({
        before: contenido.slice(Math.max(0, from - CONTEXT), from),
        match: match[0],
        after: contenido.slice(to, to + CONTEXT),
        replacement,
        from,
        to,
      });
    }
  }
  const matches = (value: string) => value.match(pattern)?.some((found) => found !== '') ?? false;
  const inName = matches(doc.nombre);
  const tags = doc.etiquetas.filter(matches);
  if (count === 0 && !inName && tags.length === 0) return null;
  return {
    id: doc.id,
    count,
    fragments,
    inName,
    tags,
    replaced:
      query.replacement !== null && count > 0 ? pieces.join('') + contenido.slice(end) : null,
    base: doc.contentHash,
  };
}

export function searchDocuments(
  docs: readonly SearchableDocument[],
  query: SearchQuery,
): SearchResult[] {
  if (!query.text) return [];
  const pattern = compile(query);
  return docs
    .filter((doc) => !query.favorites || doc.favorito)
    .map((doc) => searchDocument(doc, query, pattern))
    .filter((result) => result !== null);
}

export interface SearchRequest {
  token: number;
  /** Solo cuando cambian: copiarlos en cada consulta sería lento. */
  docs?: SearchableDocument[];
  query: SearchQuery;
}

export type SearchResponse =
  { token: number; results: SearchResult[] } | { token: number; error: 'invalid' };

/** Atiende peticiones y recuerda los documentos entre una y otra. */
export function createSearcher(): (request: SearchRequest) => SearchResponse {
  let known: SearchableDocument[] = [];
  return ({ token, docs, query }) => {
    if (docs) known = docs;
    try {
      return { token, results: searchDocuments(known, query) };
    } catch {
      return { token, error: 'invalid' };
    }
  };
}
