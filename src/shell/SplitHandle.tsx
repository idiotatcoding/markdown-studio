import { type KeyboardEvent, type PointerEvent, useRef } from 'react';
import { useVaultI18n } from '../i18n/vault';
import { DEFAULT_SPLIT, setPreferences, SPLIT_LIMITS, usePreferences } from '../state/preferences';
import './split.css';

const [MIN, MAX] = SPLIT_LIMITS;
const STEP = 5;

const clamp = (value: number): number => Math.min(MAX, Math.max(MIN, Math.round(value * 10) / 10));

/** Separador entre el editor y la vista previa. Con doble clic vuelve a su sitio. */
export default function SplitHandle() {
  const v = useVaultI18n();
  const { split } = usePreferences();
  const dragged = useRef<number | null>(null);
  const save = (value: number) => {
    setPreferences({ split: clamp(value) });
  };

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    if (event.button !== 0) return;
    event.preventDefault(); // Si no, al arrastrar se selecciona el texto.
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.focus({ preventScroll: true });
    dragged.current = split;
  };
  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    const panes = event.currentTarget.parentElement;
    if (dragged.current === null || !panes) return;
    const { left, width } = panes.getBoundingClientRect();
    dragged.current = clamp(((event.clientX - left) / width) * 100);
    // Se guarda al soltar: escribir la preferencia en cada paso frenaría el arrastre.
    panes.style.setProperty('--split', `${dragged.current}%`);
  };
  const onDragEnd = () => {
    if (dragged.current !== null) save(dragged.current);
    dragged.current = null;
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const target = {
      ArrowLeft: split - STEP,
      ArrowRight: split + STEP,
      Home: MIN,
      End: MAX,
      Enter: DEFAULT_SPLIT,
    }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    save(target);
  };

  return (
    <div
      className="split-handle"
      role="separator"
      tabIndex={0}
      aria-orientation="vertical"
      aria-label={v.splitHandle}
      title={v.splitHint}
      aria-valuenow={Math.round(split)}
      aria-valuemin={MIN}
      aria-valuemax={MAX}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onDragEnd}
      onPointerCancel={onDragEnd}
      onDoubleClick={() => {
        save(DEFAULT_SPLIT);
      }}
      onKeyDown={onKeyDown}
    />
  );
}
