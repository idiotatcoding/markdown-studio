import { startTransition, useEffect, useRef, useState } from 'react';
import { type Dictionary, useI18n } from '../i18n';
import { RenderClient } from '../renderer/renderClient';
import { draftLength, getDraftText, subscribeDraft } from '../state/draft';
import { onPause } from '../state/onPause';
import type { RenderLabels } from '../types';
import { type KeyedBlock, keyBlocks, nextToMount } from './blocks';

export interface Rendered {
  /** Los que ya se pueden mostrar. Un documento largo llega por partes. */
  blocks: KeyedBlock[];
  all: KeyedBlock[];
  /** Texto del que salen los bloques: puede ir por detrás del editor. */
  markdown: string;
}

const labelsFor = (t: Dictionary): RenderLabels => ({
  callouts: t.callouts,
  footnotes: t.footnotes,
  footnoteBack: t.footnoteBack,
});

/** Renderiza el borrador en el worker mientras la vista previa está visible. */
export function useRenderedBlocks(active: boolean): Rendered | null {
  const t = useI18n();
  const [rendered, setRendered] = useState<Rendered | null>(null);
  const [failed, setFailed] = useState(false);
  const client = useRef<RenderClient>(null);

  useEffect(() => {
    const instance = new RenderClient(
      (blocks, markdown) => {
        // Transición: si se pulsa una tecla mientras se aplica, la tecla va primero.
        startTransition(() => {
          setRendered((previous) => {
            const all = keyBlocks(previous?.all ?? [], blocks);
            return { all, blocks: nextToMount(all, previous?.blocks ?? []), markdown };
          });
        });
      },
      () => {
        setFailed(true);
      },
    );
    client.current = instance;
    return () => {
      instance.dispose();
      client.current = null;
    };
  }, []);

  // Cada parte espera a que se haya pintado la anterior: entre una y otra se atienden las teclas.
  useEffect(() => {
    if (!rendered || rendered.blocks.length === rendered.all.length) return;
    const timer = setTimeout(() => {
      startTransition(() => {
        setRendered((latest) => latest && { ...latest, blocks: nextToMount(latest.all, latest.blocks) });
      });
    });
    return () => {
      clearTimeout(timer);
    };
  }, [rendered]);

  useEffect(() => {
    if (!active) return;
    const render = () => {
      client.current?.render({ markdown: getDraftText(), labels: labelsFor(t) });
    };
    render();
    // Con un documento largo, aplicar cada resultado cuesta más que la propia tecla.
    const { run, stop } = onPause(render, draftLength);
    const unsubscribe = subscribeDraft(run);
    return () => {
      stop();
      unsubscribe();
    };
  }, [active, t]);

  // El Error Boundary de la vista previa muestra el aviso y permite reintentar.
  if (failed) throw new Error('El renderizador no ha respondido');
  return rendered;
}
