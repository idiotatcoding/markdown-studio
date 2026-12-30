import type { EditorView } from '@codemirror/view';
import { expect, it } from 'vitest';
import { interpolate, syncScroll } from './scrollSync';

const anchors = [
  { line: 0, top: 0 },
  { line: 10, top: 100 },
  { line: 20, top: 500 },
];

it.each([
  [0, 0],
  [5, 50],
  [10, 100],
  [15, 300],
  [20, 500],
  [99, 500],
  [-1, 0],
])('interpola la línea %d en %d px y al revés', (line, top) => {
  expect(interpolate(anchors, line, 'line', 'top')).toBe(top);
  if (line >= 0 && line <= 20) expect(interpolate(anchors, top, 'top', 'line')).toBe(line);
});

it('un aviso atrasado de la vista previa no mueve el editor, y un salto de la persona sí', () => {
  const editor = document.createElement('div');
  const preview = document.createElement('div');
  const content = document.createElement('div');
  content.innerHTML = '<div data-line="0"></div>';
  preview.append(content);
  const view = {
    scrollDOM: editor,
    hasFocus: false,
    documentPadding: { top: 0 },
    state: { doc: { lines: 1, line: () => ({ from: 0 }) } },
    lineBlockAt: () => ({ top: 0, height: 0 }),
  } as unknown as EditorView;
  for (const element of [editor, preview]) {
    Object.defineProperty(element, 'scrollHeight', { value: 1000 });
    Object.defineProperty(element, 'clientHeight', { value: 100 });
  }
  editor.scrollTop = 800;
  preview.scrollTop = 500;

  const stop = syncScroll(view, preview, content);
  preview.dispatchEvent(new Event('scroll'));
  expect(editor.scrollTop).toBe(800);

  preview.scrollTop = 0;
  preview.dispatchEvent(new Event('scroll'));
  expect(editor.scrollTop).toBe(0);
  stop();
});
