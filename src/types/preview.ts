import type { DocumentStats } from './document';

/** El token crece en cada petición; el hilo principal descarta respuestas con token menor. */
export interface RenderRequest {
  token: number;
  markdown: string;
}

export interface HeadingEntry {
  level: 1 | 2 | 3 | 4 | 5 | 6;
  text: string;
  slug: string;
  line: number;
}

export type RenderResponse =
  | {
      token: number;
      ok: true;
      /** HTML sin sanitizar: solo puede consumirlo SafeHtml. */
      unsafeHtml: string;
      headings: HeadingEntry[];
      stats: DocumentStats;
      uses: { math: boolean; mermaid: boolean; languages: string[] };
    }
  | { token: number; ok: false; error: string };
