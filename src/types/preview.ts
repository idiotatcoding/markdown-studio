export type CalloutKind = 'note' | 'tip' | 'important' | 'warning' | 'caution';

/** Textos que el renderizador escribe en el HTML. El worker no conoce el idioma. */
export interface RenderLabels {
  callouts: Record<CalloutKind, string>;
  footnotes: string;
  footnoteBack: string;
}

export interface Heading {
  level: number;
  text: string;
  /** Desde 0. */
  line: number;
  /** `id` del encabezado en la vista previa, sin prefijo. */
  slug: string;
}

/** Un `[[enlace]]` a otro documento. */
export interface WikiLink {
  target: string;
  /** Posición en el texto, corchetes incluidos. */
  from: number;
  to: number;
  /** La línea en la que está. */
  context: string;
}

/** El token crece en cada petición; el hilo principal descarta respuestas con otro token. */
export interface RenderRequest {
  token: number;
  markdown: string;
  labels: RenderLabels;
}

/** Bloque de primer nivel: la vista previa solo reemplaza los que cambian. */
export interface RenderedBlock {
  /** HTML sin sanitizar: solo puede consumirlo SafeHtml. */
  unsafeHtml: string;
  /** Línea del bloque en el documento, desde 0. Los `data-line` interiores son relativos a ella. */
  line: number;
  /** Las de sus tarjetas de repaso, sin formato, si las tiene. */
  questions?: string[];
}

export type RenderResponse =
  { token: number; ok: true; blocks: RenderedBlock[] } | { token: number; ok: false };

/** Consultas sueltas al mismo worker: no producen HTML. */
export type AnalysisJob =
  | { kind: 'headings'; markdown: string }
  | { kind: 'links' | 'questions'; texts: string[] };

export type AnalysisRequest = AnalysisJob & { token: number };

export type AnalysisResponse =
  | { token: number; ok: true; headings: Heading[] }
  | { token: number; ok: true; links: WikiLink[][] }
  | { token: number; ok: true; questions: string[][] }
  | { token: number; ok: false };
