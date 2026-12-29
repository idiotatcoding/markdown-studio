import { Check, type LucideIcon } from 'lucide-react';
import { type ComponentProps, type KeyboardEvent, type ReactNode, useId, useLayoutEffect, useRef, useState } from 'react';
import { ICON } from './icon';

export interface MenuItem {
  label: string;
  icon: LucideIcon;
  onSelect: () => void;
  /** Solo en las opciones que se activan: si lo está. */
  checked?: boolean;
}

interface Props {
  /** Nombre accesible del botón cuando solo tiene un icono. */
  label?: string;
  className: string;
  children: ReactNode;
  items: MenuItem[];
  /** Lo que necesite el botón dentro de una barra de herramientas. */
  button?: Pick<ComponentProps<'button'>, 'tabIndex' | 'onFocus'>;
}

const MARGIN = 8;

/** Debajo del botón o, si no cabe, encima. */
function place(menu: HTMLElement, button: HTMLElement): void {
  const anchor = button.getBoundingClientRect();
  const { width, height } = menu.getBoundingClientRect();
  const below = anchor.bottom + 4;
  const top = below + height > innerHeight - MARGIN ? anchor.top - height - 4 : below;
  menu.style.top = `${Math.max(MARGIN, top)}px`;
  menu.style.left = `${Math.max(MARGIN, Math.min(anchor.left, innerWidth - width - MARGIN))}px`;
}

function moveFocus(event: KeyboardEvent<HTMLElement>): void {
  const items = [...event.currentTarget.querySelectorAll('button')];
  const current = items.indexOf(event.target as HTMLButtonElement);
  const target = {
    ArrowDown: current + 1,
    ArrowUp: current - 1,
    Home: 0,
    End: -1,
  }[event.key];
  if (target === undefined) return;
  event.preventDefault();
  items.at(target % items.length)?.focus();
}

/** Menú de acciones. `popover` nativo: capa superior, Escape y cierre al pulsar fuera. */
export function Menu({ label, className, children, items, button: extra }: Props) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const element = menu.current;
    if (!open || !element || !button.current) return;
    const onToggle = (event: ToggleEvent) => {
      if (event.newState === 'closed') setOpen(false);
    };
    element.showPopover();
    place(element, button.current);
    element.querySelector('button')?.focus();
    element.addEventListener('toggle', onToggle);
    return () => {
      element.removeEventListener('toggle', onToggle);
    };
  }, [open]);

  return (
    <>
      <button
        ref={button}
        type="button"
        className={className}
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        // Abierto, el propio navegador lo cierra al volver a pulsar el botón.
        popoverTarget={open ? id : undefined}
        onClick={(event) => {
          if (open) return;
          // Al volver de aquí ya tiene `popoverTarget`: el navegador lo cerraría en el mismo clic.
          event.preventDefault();
          setOpen(true);
        }}
        {...extra}
      >
        {children}
      </button>
      {open && (
        <div
          ref={menu}
          id={id}
          popover="auto"
          className="menu"
          role="menu"
          aria-label={label}
          onKeyDown={(event) => {
            if (event.key === 'Tab') menu.current?.hidePopover();
            else moveFocus(event);
          }}
        >
          {items.map(({ label: name, icon: Icon, onSelect, checked }) => (
            <button
              key={name}
              type="button"
              role={checked === undefined ? 'menuitem' : 'menuitemcheckbox'}
              aria-checked={checked}
              tabIndex={-1}
              onClick={() => {
                menu.current?.hidePopover();
                button.current?.focus();
                onSelect();
              }}
            >
              <Icon {...ICON.button} />
              <span>{name}</span>
              {checked && <Check {...ICON.button} className="menu-check" />}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
