import type { DiagramColors } from '../themes/variables';

// Importados por su nombre y bajo demanda: el presupuesto excluye sus archivos por la ruta.

/** `mathml` no necesita ni la hoja de estilos ni las fuentes de KaTeX. */
export async function renderFormula(
  tex: string,
  displayMode: boolean,
  output: 'html' | 'mathml' | 'htmlAndMathml' = 'htmlAndMathml',
): Promise<string> {
  const [{ default: katex }] = await Promise.all([
    import('katex'),
    output === 'mathml' ? null : import('katex/dist/katex.min.css'),
  ]);
  return katex.renderToString(tex, {
    output,
    displayMode,
    trust: false,
    throwOnError: false,
    errorColor: 'var(--warning)',
    strict: 'ignore',
    maxSize: 50,
    maxExpand: 1000,
  });
}

/** Con los colores y la fuente del tema. La fuente tiene que estar lista: Mermaid mide cada rótulo. */
export async function renderDiagram(
  id: string,
  source: string,
  { dark, font, ...colors }: DiagramColors,
): Promise<string> {
  const [{ default: mermaid }] = await Promise.all([
    import('mermaid'),
    // Sin ella, los rótulos usan la de reserva.
    'fonts' in document ? document.fonts.load(`16px ${font}`).catch(() => null) : null,
  ]);
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    theme: 'base',
    fontFamily: font,
    themeVariables: { ...colors, darkMode: dark, fontFamily: font },
  });
  return (await mermaid.render(id, source)).svg;
}
