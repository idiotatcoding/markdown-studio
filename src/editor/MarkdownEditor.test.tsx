import { render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { MarkdownEditor } from './MarkdownEditor';

test('muestra el texto más reciente aunque cambie entre el renderizado y el montaje', () => {
  const getInitialText = vi.fn(() => 'guardado en otra pestaña').mockReturnValueOnce('antiguo');
  render(
    <MarkdownEditor
      getInitialText={getInitialText}
      onChange={vi.fn()}
      locale="es"
      dark={false}
      focus={false}
      typewriter={false}
      spellcheck
      textSize={100}
      formatted={null}
      readOnly={false}
      selection={null}
    />,
  );
  expect(screen.getByRole('textbox')).toHaveTextContent('guardado en otra pestaña');
});
