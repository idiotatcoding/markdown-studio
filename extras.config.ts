import { gzipSync } from 'node:zlib';
import type { Plugin } from 'vite';

/**
 * Lo que la aplicación solo necesita en algunos documentos: los lenguajes del código, las fórmulas y
 * los diagramas. Su código y lo que solo se alcanza a través de él se descarga aparte.
 */
const OPTIONAL =
  /[\\/](node_modules[\\/](katex|mermaid|@mermaid-js|@codemirror[\\/](lang-|legacy-modes))|src[\\/]editor[\\/]lightLanguages)|^\0?virtual:rare-languages/;
/** Las fuentes de los demás temas y de las fórmulas. La primera es la del tema por defecto. */
const DEFAULT_FONT = /hanken-grotesk/;
/** Vite quita el archivo de JavaScript que solo cargaba esta hoja, así que no se llega a ella. */
const FORMULA_CSS = /\/katex-[\w-]+\.css$/;

interface Chunk {
  fileName: string;
  facadeModuleId: string | null;
  isEntry: boolean;
  imports: readonly string[];
  dynamicImports: readonly string[];
  viteMetadata?: { importedCss: ReadonlySet<string> };
}

/** Archivos que hacen falta siempre, siguiendo los `import` desde la entrada. */
export function essentialFiles(chunks: readonly Chunk[]): Set<string> {
  const byName = new Map(chunks.map((chunk) => [chunk.fileName, chunk]));
  const files = new Set<string>();
  const visit = (name: string, dynamic: boolean) => {
    const chunk = byName.get(name);
    if (!chunk || files.has(name)) return;
    if (dynamic && OPTIONAL.test(chunk.facadeModuleId ?? '')) return;
    files.add(name);
    for (const css of chunk.viteMetadata?.importedCss ?? []) files.add(css);
    for (const next of chunk.imports) visit(next, false);
    for (const next of chunk.dynamicImports) visit(next, true);
  };
  for (const { isEntry, fileName } of chunks) if (isEntry) visit(fileName, false);
  if (files.size === 0) throw new Error('No hay ninguna entrada');
  return files;
}

/**
 * Archivos que el service worker no guarda al instalarse. `extras.json` los lista con su tamaño al
 * descargarlos: `src/pwa/extras.ts` los pide después, según la conexión.
 */
export function offlineExtras(): { plugin: Plugin; isExtra: (url: string) => boolean } {
  const extras = new Set<string>();
  return {
    isExtra: (url) => extras.has(url),
    plugin: {
      name: 'offline-extras',
      apply: 'build',
      generateBundle: {
        order: 'post',
        handler(_options, bundle) {
          const all = Object.values(bundle);
          const chunks = all.filter((file) => file.type === 'chunk');
          const essential = essentialFiles(chunks);
          const reached = new Set(
            chunks.flatMap(({ fileName, viteMetadata }) => [
              fileName,
              ...(viteMetadata?.importedCss ?? []),
            ]),
          );
          const sizes: Record<string, number> = {};
          for (const file of all) {
            const { fileName } = file;
            const font = fileName.endsWith('.woff2');
            // Un worker no figura entre los `import`: se queda en lo que hace falta siempre.
            const extra = font
              ? !DEFAULT_FONT.test(fileName)
              : FORMULA_CSS.test(fileName) || (reached.has(fileName) && !essential.has(fileName));
            if (!extra) continue;
            extras.add(fileName);
            const content = file.type === 'chunk' ? file.code : file.source;
            sizes[`/${fileName}`] = font ? content.length : gzipSync(content).length;
          }
          this.emitFile({ type: 'asset', fileName: 'extras.json', source: JSON.stringify(sizes) });
        },
      },
    },
  };
}
