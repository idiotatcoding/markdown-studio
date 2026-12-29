import { type EditorState, type Extension, StateEffect, StateField } from '@codemirror/state';
import { EditorView, ViewPlugin } from '@codemirror/view';

interface Range {
  from: number;
  to: number;
}

interface Reveal {
  focused: boolean;
  /** Con el ratón pulsado no cambia nada: el texto se movería debajo de la selección. */
  pressed: boolean;
  /** Donde se está escribiendo: ahí se ven las marcas de Markdown. */
  ranges: readonly Range[];
}

export const setFocused = StateEffect.define<boolean>();
const setPressed = StateEffect.define<boolean>();

/** Una selección se ve aunque el foco esté en otro sitio, como en el panel de búsqueda. */
const rangesFor = (state: EditorState, focused: boolean): Range[] =>
  state.readOnly
    ? []
    : state.selection.ranges
        .filter(({ empty }) => focused || !empty)
        .map(({ from, to }) => ({ from, to }));

const sameRanges = (a: readonly Range[], b: readonly Range[]): boolean =>
  a.length === b.length &&
  a.every(({ from, to }, index) => from === b[index]?.from && to === b[index].to);

export const reveal = StateField.define<Reveal>({
  create: (state) => ({ focused: false, pressed: false, ranges: rangesFor(state, false) }),
  update: (value, transaction) => {
    let { focused, pressed } = value;
    for (const effect of transaction.effects) {
      if (effect.is(setFocused)) focused = effect.value;
      if (effect.is(setPressed)) pressed = effect.value;
    }
    const { changes, docChanged, state } = transaction;
    const ranges = pressed
      ? docChanged
        ? value.ranges.map(({ from, to }) => ({ from: changes.mapPos(from), to: changes.mapPos(to) }))
        : value.ranges
      : rangesFor(state, focused);
    const kept = sameRanges(ranges, value.ranges) ? value.ranges : ranges;
    return focused === value.focused && pressed === value.pressed && kept === value.ranges
      ? value
      : { focused, pressed, ranges: kept };
  },
});

/** ¿Está el cursor en ese trozo o en su borde? */
export const isRevealed = (state: EditorState, from: number, to: number): boolean =>
  state.field(reveal).ranges.some((range) => range.from <= to && range.to >= from);

export const revealing: Extension = [
  reveal,
  EditorView.focusChangeEffect.of((_state, focusing) => setFocused.of(focusing)),
  // Al activarse con el foco ya en el editor, no hay ningún cambio de foco del que enterarse.
  ViewPlugin.define((view) => {
    let destroyed = false;
    queueMicrotask(() => {
      if (!destroyed && view.hasFocus) view.dispatch({ effects: setFocused.of(true) });
    });
    return {
      destroy: () => {
        destroyed = true;
      },
    };
  }),
  EditorView.domEventObservers({
    mousedown: (event, view) => {
      if (event.button !== 0) return;
      view.dispatch({ effects: setPressed.of(true) });
      const released = new AbortController();
      const release = () => {
        released.abort();
        if (view.dom.isConnected) view.dispatch({ effects: setPressed.of(false) });
      };
      // Al arrastrar texto seleccionado no llega `mouseup`.
      for (const name of ['mouseup', 'dragend', 'blur']) {
        window.addEventListener(name, release, { signal: released.signal });
      }
    },
  }),
];
