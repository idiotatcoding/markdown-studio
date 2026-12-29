import { redo, undo } from '@codemirror/commands';
import type { EditorView } from '@codemirror/view';
import {
  Bold,
  Code,
  Heading1,
  Heading2,
  Heading3,
  Heading4,
  Heading5,
  Heading6,
  Image,
  ImagePlus,
  Italic,
  Link,
  List,
  ListOrdered,
  ListTodo,
  type LucideIcon,
  Minus,
  Quote,
  Redo2,
  ScanLine,
  Strikethrough,
  Table,
  Undo2,
  UnfoldVertical,
} from 'lucide-react';
import { type KeyboardEvent, useState } from 'react';
import { type Dictionary, useI18n } from '../i18n';
import { setPreferences, usePreferences } from '../state/preferences';
import { IconButton } from '../ui/IconButton';
import { ICON } from '../ui/icon';
import { useEditor } from './activeEditor';
import {
  appendBlock,
  insertLink,
  toggleCode,
  toggleHeading,
  toggleInline,
  toggleList,
  toggleQuote,
} from './commands';
import { pickImages } from './insertImages';
import { tableText } from './slashCommands';

interface Action {
  label: string;
  icon: LucideIcon;
  run: (view: EditorView) => void;
}

const HEADINGS = [Heading1, Heading2, Heading3, Heading4, Heading5, Heading6];

function formatGroups(t: Dictionary, table: string): Action[][] {
  const heading = (icon: LucideIcon, index: number): Action => ({
    label: t.toolbar.heading(index + 1),
    icon,
    run: (view) => {
      toggleHeading(view, index + 1);
    },
  });
  const inline = (label: string, icon: LucideIcon, marker: string): Action => ({
    label,
    icon,
    run: (view) => {
      toggleInline(view, marker);
    },
  });
  const list = (label: string, icon: LucideIcon, kind: Parameters<typeof toggleList>[1]): Action => ({
    label,
    icon,
    run: (view) => {
      toggleList(view, kind);
    },
  });
  return [
    HEADINGS.map(heading),
    [
      inline(t.toolbar.bold, Bold, '**'),
      inline(t.toolbar.italic, Italic, '*'),
      inline(t.toolbar.strikethrough, Strikethrough, '~~'),
    ],
    [
      list(t.toolbar.bulletList, List, 'bullet'),
      list(t.toolbar.orderedList, ListOrdered, 'ordered'),
      list(t.toolbar.taskList, ListTodo, 'task'),
    ],
    [
      { label: t.toolbar.link, icon: Link, run: insertLink },
      { label: t.toolbar.imageFile, icon: ImagePlus, run: pickImages },
      {
        label: t.toolbar.image,
        icon: Image,
        run: (view) => {
          insertLink(view, true);
        },
      },
      { label: t.toolbar.quote, icon: Quote, run: toggleQuote },
      { label: t.toolbar.code, icon: Code, run: toggleCode },
      {
        label: t.toolbar.table,
        icon: Table,
        run: (view) => {
          appendBlock(view, table);
        },
      },
      {
        label: t.toolbar.rule,
        icon: Minus,
        run: (view) => {
          appendBlock(view, '---');
        },
      },
    ],
  ];
}

/** Una sola parada de tabulación; dentro se avanza con las flechas, Inicio y Fin. */
function moveFocus(event: KeyboardEvent<HTMLElement>): void {
  const buttons = [...event.currentTarget.querySelectorAll('button')];
  const current = buttons.indexOf(event.target as HTMLButtonElement);
  const last = buttons.length - 1;
  const target = {
    ArrowRight: current === last ? 0 : current + 1,
    ArrowLeft: current === 0 ? last : current - 1,
    Home: 0,
    End: last,
  }[event.key];
  if (target === undefined || current === -1) return;
  event.preventDefault();
  buttons[target]?.focus();
}

export function Toolbar() {
  const t = useI18n();
  const { locale, focusMode, typewriterMode } = usePreferences();
  const { view, failed, canUndo, canRedo } = useEditor();
  const [current, setCurrent] = useState(0);
  // Con el editor de emergencia, los botones no tendrían efecto.
  if (failed) return null;

  const groups = formatGroups(t, tableText(locale)).map((group) =>
    group.map((action) => ({
      ...action,
      props: {
        onClick: () => {
          if (!view) return; // Se está creando: dura menos de un fotograma.
          action.run(view);
          view.focus();
        },
      },
    })),
  );
  const history = [
    { label: t.toolbar.undo, icon: Undo2, run: undo, enabled: canUndo },
    { label: t.toolbar.redo, icon: Redo2, run: redo, enabled: canRedo },
  ].map(({ enabled, run, ...rest }) => ({
    ...rest,
    // Desactivado pero enfocable: así no se pierde el foco al agotar el historial.
    props: { 'aria-disabled': !enabled, onClick: () => enabled && view && run(view) },
  }));
  const modes = [
    {
      label: t.toolbar.focusMode,
      icon: ScanLine,
      props: {
        'aria-pressed': focusMode,
        onClick: () => {
          setPreferences({ focusMode: !focusMode });
        },
      },
    },
    {
      label: t.toolbar.typewriterMode,
      icon: UnfoldVertical,
      props: {
        'aria-pressed': typewriterMode,
        onClick: () => {
          setPreferences({ typewriterMode: !typewriterMode });
        },
      },
    },
  ];

  let index = 0;
  return (
    // Firefox pararía también en la barra, por tener scroll, antes de llegar a los botones.
    <div
      className="toolbar"
      role="toolbar"
      tabIndex={-1}
      aria-label={t.toolbar.label}
      onKeyDown={moveFocus}
    >
      {[...groups, history, modes].map((group, position) => (
        <div key={position} className="toolbar-group">
          {group.map(({ label, icon: Icon, props }) => {
            const own = index++;
            return (
              <IconButton
                key={label}
                label={label}
                tabIndex={own === current ? 0 : -1}
                onFocus={() => {
                  setCurrent(own);
                }}
                // El clic no quita el foco ni la selección al editor.
                onMouseDown={(event) => {
                  event.preventDefault();
                }}
                {...props}
              >
                <Icon {...ICON.button} />
              </IconButton>
            );
          })}
        </div>
      ))}
    </div>
  );
}
