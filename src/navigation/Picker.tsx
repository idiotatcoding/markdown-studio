import { type KeyboardEvent, useEffect, useId, useMemo, useState } from 'react';
import { useNavigationI18n } from '../i18n/navigation';
import { closeDialog } from '../state/dialog';
import { matching, type Option } from './matching';

const LIMIT = 100;
const PAGE = 8;

interface Props {
  label: string;
  /** null mientras se leen. */
  options: readonly Option[] | null;
  /** Aviso cuando no hay nada que elegir, sin haber escrito y tras escribir. */
  empty: string;
  noMatch: string;
}

/** Lista con filtro: el foco no sale del campo y las flechas cambian de opción. */
export function Picker({ label, options, empty, noMatch }: Props) {
  const n = useNavigationI18n();
  const listId = useId();
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState(0);
  /** Hasta que se escribe o se elige: si no, un lector de pantalla diría la opción y no el campo. */
  const [touched, setTouched] = useState(false);
  const found = useMemo(() => matching(options ?? [], query), [options, query]);
  const shown = found.slice(0, LIMIT);
  // La lista puede haberse acortado, por ejemplo al borrarse un documento en otra pestaña.
  const active = Math.min(chosen, Math.max(0, shown.length - 1));
  const activeId = shown.length > 0 ? `${listId}-${active}` : undefined;

  useEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView({ block: 'nearest' });
  }, [activeId]);

  const run = (option: Option | undefined) => {
    if (!option) return;
    // Antes de la acción, que puede abrir otra ventana.
    closeDialog();
    option.run();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    const last = shown.length - 1;
    const next = {
      ArrowDown: active === last ? 0 : active + 1,
      ArrowUp: active === 0 ? last : active - 1,
      PageDown: Math.min(last, active + PAGE),
      PageUp: Math.max(0, active - PAGE),
    }[event.key];
    if (event.key === 'Enter') run(shown[active]);
    else if (next === undefined) return;
    else {
      setChosen(Math.max(0, next));
      setTouched(true);
    }
    event.preventDefault();
  };

  let status: string;
  if (options === null) status = `${n.loading}...`;
  else if (options.length === 0) status = empty;
  else status = found.length === 0 ? noMatch : n.resultCount(shown.length, found.length);

  return (
    <div className="picker">
      <input
        type="text"
        className="input"
        role="combobox"
        aria-label={label}
        aria-autocomplete="list"
        aria-expanded={shown.length > 0}
        aria-controls={listId}
        aria-activedescendant={touched ? activeId : undefined}
        placeholder={label}
        autoFocus
        data-autofocus
        autoComplete="off"
        spellCheck={false}
        value={query}
        onKeyDown={onKeyDown}
        onChange={(event) => {
          setQuery(event.target.value);
          setChosen(0);
          setTouched(true);
        }}
      />
      <p role="status" className="hint">
        {status}
      </p>
      <ul id={listId} className="picker-list" role="listbox" aria-label={label}>
        {shown.map((option, index) => (
          <li
            key={index}
            id={`${listId}-${index}`}
            role="option"
            aria-selected={touched && index === active}
            data-active={index === active || undefined}
            style={option.depth ? { paddingLeft: 12 + option.depth * 16 } : undefined}
            // El foco sigue en el campo.
            onMouseDown={(event) => {
              event.preventDefault();
            }}
            onClick={() => {
              run(option);
            }}
          >
            <span>{option.label}</span>
            {option.detail && <small>{option.detail}</small>}
            {option.keys && <kbd>{option.keys}</kbd>}
          </li>
        ))}
      </ul>
    </div>
  );
}
