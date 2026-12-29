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

export async function renderDiagram(id: string, source: string, dark: boolean): Promise<string> {
  const { default: mermaid } = await import('mermaid');
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    theme: dark ? 'dark' : 'default',
  });
  return (await mermaid.render(id, source)).svg;
}
