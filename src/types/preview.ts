export type CalloutKind = 'note' | 'tip' | 'important' | 'warning' | 'caution';

/** Textos que el renderizador escribe en el HTML. El worker no conoce el idioma. */
export interface RenderLabels {
  callouts: Record<CalloutKind, string>;
  footnotes: string;
  footnoteBack: string;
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
}

export type RenderResponse =
  { token: number; ok: true; blocks: RenderedBlock[] } | { token: number; ok: false };
