// Importados por su nombre y bajo demanda: el presupuesto excluye sus archivos por la ruta.

export async function renderFormula(tex: string, displayMode: boolean): Promise<string> {
  const [{ default: katex }] = await Promise.all([
    import('katex'),
    import('katex/dist/katex.min.css'),
  ]);
  return katex.renderToString(tex, {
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
