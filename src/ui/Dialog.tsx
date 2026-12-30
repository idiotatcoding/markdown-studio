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
  /** Su texto se dice al abrirla, aunque el foco vaya a un botón. */
  described?: boolean;
}

/** `<dialog>` nativo: el navegador atrapa el foco, lo devuelve al cerrar y gestiona Escape. */
export function Dialog({
  title,
  onClose,
  children,
  variant = 'modal',
  alert = false,
  described = alert,
}: Props) {
  const t = useI18n();
  const titleId = useId();
  const contentId = useId();
  const ref = useRef<HTMLDialogElement>(null);
  const pressedOutside = useRef(false);

  // Layout effect: al desmontar, close() debe correr con el diálogo aún en el DOM para devolver el foco.
  useLayoutEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement;
    dialog?.showModal();
    // `autoFocus` de React actúa antes, con el diálogo aún cerrado, y no deja el atributo en el HTML.
    // Si nada lo pide, el foco va a la ventana: un lector de pantalla dice su título y no «Cerrar».
    (dialog?.querySelector<HTMLElement>('[data-autofocus]') ?? dialog)?.focus();
    return () => {
      dialog?.close();
      // WebKit no siempre lo devuelve: el resto de la página acaba de dejar de estar inerte.
      const lost = document.activeElement === document.body;
      if (lost && opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      className={`dialog dialog-${variant}`}
      role={alert ? 'alertdialog' : undefined}
      aria-labelledby={titleId}
      aria-describedby={described ? contentId : undefined}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onPointerDown={(event) => {
        pressedOutside.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        // Al seleccionar texto y soltar fuera también llega aquí, pero la pulsación empezó dentro.
        if (event.target === event.currentTarget && pressedOutside.current) onClose();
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
