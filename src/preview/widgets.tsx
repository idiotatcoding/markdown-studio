import { Check, Copy, Link2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useI18n } from '../i18n';
import { SafeHtml } from '../renderer/SafeHtml';
import { notify } from '../state/notice';
import { ICON } from '../ui/icon';
import type { DiagramColors } from '../themes/variables';
import { renderDiagram, renderFormula } from './generated';

const COPIED_FOR = 2000;

function useCopy(text: string): [copied: boolean, copy: () => void] {
  const t = useI18n();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => {
      setCopied(false);
    }, COPIED_FOR);
    return () => {
      clearTimeout(timer);
    };
  }, [copied]);
  const copy = () => {
    navigator.clipboard.writeText(text).then(
      () => {
        setCopied(true);
      },
      () => {
        notify(t.copyFailed);
      },
    );
  };
  return [copied, copy];
}

export function CopyCode({ code }: { code: string }) {
  const t = useI18n();
  const [copied, copy] = useCopy(code);
  const Icon = copied ? Check : Copy;
  return (
    <button type="button" className="button md-copy" onClick={copy}>
      <Icon {...ICON.button} />
      <span aria-live="polite">{copied ? t.copied : t.copy}</span>
    </button>
  );
}

export function CopyAnchor({ slug, heading }: { slug: string; heading: string }) {
  const t = useI18n();
  const [copied, copy] = useCopy(`#${slug}`);
  const Icon = copied ? Check : Link2;
  return (
    <>
      <button
        type="button"
        className="icon-button md-anchor"
        aria-label={t.copyAnchor(heading)}
        title={t.copyAnchor(heading)}
        onClick={copy}
      >
        <Icon {...ICON.button} />
      </button>
      <span className="visually-hidden" aria-live="polite">
        {copied ? t.copied : ''}
      </span>
    </>
  );
}

type Output = { html: string } | { failed: true; offline?: boolean } | null;

export function Formula({ tex, display }: { tex: string; display: boolean }) {
  const [output, setOutput] = useState<Output>(null);
  useEffect(() => {
    let current = true;
    renderFormula(tex, display).then(
      (html) => {
        if (current) setOutput({ html });
      },
      () => {
        if (current) setOutput({ failed: true });
      },
    );
    return () => {
      current = false;
    };
  }, [tex, display]);
  if (output && 'html' in output) {
    return <SafeHtml as="span" profile="math" unsafeHtml={output.html} />;
  }
  return <code>{tex}</code>;
}

/** Último dibujo de cada línea: al editar un diagrama se mantiene hasta tener el nuevo. */
const lastDiagrams = new Map<number, string>();
let diagramCount = 0;

export function Diagram({ source, line, colors }: { source: string; line: number; colors: DiagramColors }) {
  const t = useI18n();
  const [output, setOutput] = useState<Output>(() => {
    const html = lastDiagrams.get(line);
    return html ? { html } : null;
  });
  useEffect(() => {
    let current = true;
    renderDiagram(`diagrama-${++diagramCount}`, source, colors).then(
      (html) => {
        if (!current) return;
        lastDiagrams.set(line, html);
        setOutput({ html });
      },
      (error: unknown) => {
        // Un archivo que no se puede descargar da un `TypeError`; un error de sintaxis, no.
        const offline = !navigator.onLine && error instanceof TypeError;
        if (current) setOutput({ failed: true, offline });
      },
    );
    return () => {
      current = false;
    };
    // La línea solo sirve para recuperar el dibujo anterior: moverlo no obliga a repetirlo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, colors]);

  if (output && 'html' in output) {
    return (
      <SafeHtml
        className="md-diagram"
        role="img"
        aria-label={t.diagram}
        profile="diagram"
        unsafeHtml={output.html}
      />
    );
  }
  return (
    <>
      {output && <p className="md-diagram-error">{output.offline ? t.diagramOffline : t.diagramFailed}</p>}
      <pre tabIndex={0}>
        <code>{source}</code>
      </pre>
    </>
  );
}
