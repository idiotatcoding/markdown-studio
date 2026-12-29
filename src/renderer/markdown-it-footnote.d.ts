// @types/markdown-it-footnote depende de los tipos de markdown-it 14, incompatibles con la 15.
declare module 'markdown-it-footnote' {
  import type { MarkdownIt } from 'markdown-it';

  export default function footnote(md: MarkdownIt): void;
}
