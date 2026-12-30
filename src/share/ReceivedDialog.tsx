import { useState } from 'react';
import { addWithUniqueNames } from '../documents/actions';
import { clearFilters } from '../documents/filters';
import { library } from '../documents/library';
import { buildDocument } from '../documents/model';
import { openDocument } from '../documents/session';
import { useI18n } from '../i18n';
import { useShareI18n } from '../i18n/share';
import { computeStats } from '../state/stats';
import { closeDialog, dialog } from '../state/dialog';
import type { DocumentId } from '../types';
import { rememberCopy } from './copies';
import type { SharedDocument } from './link';

/** Se pregunta antes de guardar: un enlace puede venir de cualquiera, o abrirse dos veces. */
export default function ReceivedDialog({ shared, copy }: { shared: SharedDocument | null; copy?: DocumentId | undefined }) {
  const t = useI18n();
  const s = useShareI18n();
  const { docs } = library.use();
  const [state, setState] = useState<'ready' | 'saving' | 'failed'>('ready');
  if (!shared) return <p>{s.broken}</p>;

  const mine = docs.find((doc) => doc.id === copy && !doc.enPapelera);
  const open = async (id: DocumentId, request = dialog.get()) => {
    clearFilters();
    if (!(await openDocument(id))) {
      setState('failed');
      return;
    }
    // Mientras se abría ha llegado otro enlace: la ventana ya es la suya.
    if (dialog.get() !== request) {
      setState('ready');
      return;
    }
    closeDialog();
    // El enlace abrió la ventana sin nada con el foco. En el editor, un móvil sacaría el teclado.
    setTimeout(() => document.getElementById('main')?.focus());
  };
  const save = async () => {
    const request = dialog.get();
    setState('saving');
    try {
      const [doc] = await addWithUniqueNames([await buildDocument(shared)]);
      if (!doc) return;
      await rememberCopy(shared, doc.id);
      await open(doc.id, request);
    } catch {
      setState('failed');
    }
  };
  return (
    <>
      <p>{s.received(shared.nombre, t.words(computeStats(shared.contenido).words))}</p>
      <p>{mine ? s.alreadyHere(mine.nombre) : s.receivedHint}</p>
      {state === 'failed' && <p role="alert">{s.saveFailed}</p>}
      <div className="dialog-actions">
        <button
          type="button"
          className={mine ? 'button' : 'button button-primary'}
          disabled={state === 'saving'}
          autoFocus={!mine}
          data-autofocus={mine ? undefined : true}
          onClick={() => void save()}
        >
          {mine ? s.saveAnother : s.saveCopy}
        </button>
        {mine && (
          <button
            type="button"
            className="button button-primary"
            disabled={state === 'saving'}
            autoFocus
            data-autofocus
            onClick={() => void open(mine.id)}
          >
            {s.openMine}
          </button>
        )}
      </div>
    </>
  );
}
