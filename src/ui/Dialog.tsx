import { X } from 'lucide-react';
import { type ReactNode, useId, useLayoutEffect, useRef } from 'react';
import { useI18n } from '../i18n';
import { ErrorBoundary } from './ErrorBoundary';
import { ErrorNotice } from './ErrorNotice';
import { IconButton } from './IconButton';
import { ICON } from './icon';

interface Props {
  title: string;
  onClose: () => void;
  children: ReactNode;
  variant?: 'modal' | 'wide' | 'drawer' | 'picker';
  /** Confirmación de algo que no se puede deshacer. */
  alert?: boolean;
}

/** `<dialog>` nativo: el navegador atrapa el foco, lo devuelve al cerrar y gestiona Escape. */
export function Dialog({ title, onClose, children, variant = 'modal', alert = false }: Props) {
  const t = useI18n();
  const titleId = useId();
  const contentId = useId();
  const ref = useRef<HTMLDialogElement>(null);

  // Layout effect: al desmontar, close() debe correr con el diálogo aún en el DOM para devolver el foco.
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    // `autoFocus` de React actúa antes, con el diálogo aún cerrado, y no deja el atributo en el HTML.
    dialog?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className={`dialog dialog-${variant}`}
      role={alert ? 'alertdialog' : undefined}
      aria-labelledby={titleId}
      aria-describedby={alert ? contentId : undefined}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="dialog-panel">
        <div className="dialog-header">
          <h2 id={titleId}>{title}</h2>
          <IconButton label={t.close} onClick={onClose}>
            <X {...ICON.modal} />
          </IconButton>
        </div>
        <ErrorBoundary
          fallback={(retry) => <ErrorNotice message={t.errorDialog} onRetry={retry} />}
        >
          <div id={contentId} className="dialog-content">
            {children}
          </div>
        </ErrorBoundary>
      </div>
    </dialog>
  );
}
