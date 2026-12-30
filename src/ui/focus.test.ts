import { afterEach, expect, it, vi } from 'vitest';
import { restoreFocus } from './focus';

afterEach(() => {
  document.body.replaceChildren();
});

function addButton(): HTMLButtonElement {
  const button = document.createElement('button');
  document.body.append(button);
  return button;
}

it('insiste hasta que el navegador deja enfocar', async () => {
  const opener = addButton();
  // Como WebKit nada más cerrar una ventana: las primeras llamadas no hacen nada.
  const focus = vi.spyOn(opener, 'focus');
  focus.mockImplementationOnce(() => undefined).mockImplementationOnce(() => undefined);
  restoreFocus(opener);
  expect(document.activeElement).toBe(document.body);
  await vi.waitFor(() => {
    expect(document.activeElement).toBe(opener);
  });
  expect(focus).toHaveBeenCalledTimes(3);
});

it('devuelve el foco que se queda en la ventana hasta que se quita', async () => {
  const opener = addButton();
  const inside = addButton();
  inside.focus();
  restoreFocus(opener);
  inside.remove();
  await vi.waitFor(() => {
    expect(document.activeElement).toBe(opener);
  });
});

it('no quita el foco a otro elemento', async () => {
  const opener = addButton();
  const other = addButton();
  other.focus();
  restoreFocus(opener);
  await new Promise(requestAnimationFrame);
  await new Promise(requestAnimationFrame);
  expect(document.activeElement).toBe(other);
});
