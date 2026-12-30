import { redo, undo } from '@codemirror/commands';
import type { EditorView } from '@codemirror/view';
import {
  Bold,
  BookOpen,
  ChevronDown,
  Code,
  Heading1,
  Heading2,
  Heading3,
  Heading4,
  Heading5,
  Heading6,
  Heading,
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
  Type,
  Undo2,
  UnfoldVertical,
} from 'lucide-react';
import { type ComponentProps, type KeyboardEvent, useState } from 'react';
import { type Dictionary, useI18n } from '../i18n';
import { toggleCheatSheet } from '../navigation/panel';
import { shortcut } from '../ui/keys';
import { setPreferences, usePreferences } from '../state/preferences';
import { IconButton } from '../ui/IconButton';
import { ICON } from '../ui/icon';
import { Menu, type MenuItem } from '../ui/Menu';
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
  keys?: string;
}

/** Varias acciones detrás de un botón. */
interface Group {
  label: string;
  icon: LucideIcon;
  actions: Action[];
}

const HEADINGS = [Heading1, Heading2, Heading3, Heading4, Heading5, Heading6];

/** Lo que más se usa, delante: en un móvil solo caben los ocho primeros sin desplazar la barra. */
function formatGroups(t: Dictionary, table: string): (Action | Group)[][] {
  const { toolbar } = t;
  const action = (label: string, icon: LucideIcon, run: Action['run']): Action => ({
    label,
    icon,
    run,
  });
  const inline = (label: string, icon: LucideIcon, marker: string, key?: string): Action => ({
    ...action(label, icon, (view) => {
      toggleInline(view, marker);
    }),
    ...(key ? { keys: shortcut(key) } : {}),
  });
  const list = (label: string, icon: LucideIcon, kind: Parameters<typeof toggleList>[1]) =>
    action(label, icon, (view) => {
      toggleList(view, kind);
    });
  const block = (label: string, icon: LucideIcon, text: string) =>
    action(label, icon, (view) => {
      appendBlock(view, text);
    });
  return [
    [
      {
        label: toolbar.headings,
        icon: Heading,
        actions: HEADINGS.map((icon, index) =>
          action(toolbar.heading(index + 1), icon, (view) => {
            toggleHeading(view, index + 1);
          }),
        ),
      },
      inline(toolbar.bold, Bold, '**', 'B'),
      inline(toolbar.italic, Italic, '*', 'I'),
    ],
    [
      list(toolbar.bulletList, List, 'bullet'),
      list(toolbar.taskList, ListTodo, 'task'),
      list(toolbar.orderedList, ListOrdered, 'ordered'),
    ],
    [
      action(toolbar.link, Link, insertLink),
      {
        label: toolbar.image,
        icon: Image,
        actions: [
          action(toolbar.imageFile, ImagePlus, pickImages),
          action(toolbar.imageLink, Link, (view) => {
            insertLink(view, true);
          }),
        ],
      },
    ],
    [
      inline(toolbar.strikethrough, Strikethrough, '~~'),
      action(toolbar.quote, Quote, toggleQuote),
      action(toolbar.code, Code, toggleCode),
      block(toolbar.table, Table, table),
      block(toolbar.rule, Minus, '---'),
    ],
  ];
}

/** Una sola parada de tabulación; dentro se avanza con las flechas, Inicio y Fin. */
function moveFocus(event: KeyboardEvent<HTMLElement>): void {
  // Los de un menú abierto tienen sus propias teclas.
  const buttons = [...event.currentTarget.querySelectorAll('button:not([role])')];
  const current = buttons.indexOf(event.target as Element);
  const last = buttons.length - 1;
  const target = {
    ArrowRight: current === last ? 0 : current + 1,
    ArrowLeft: current === 0 ? last : current - 1,
    Home: 0,
    End: last,
  }[event.key];
  if (target === undefined || current === -1) return;
  event.preventDefault();
  (buttons[target] as HTMLElement).focus();
}

interface Item {
  label: string;
  icon: LucideIcon;
  keys?: string | undefined;
  props?: Omit<ComponentProps<'button'>, 'aria-label' | 'title' | 'type'>;
  items?: MenuItem[];
}

export function Toolbar() {
  const t = useI18n();
  const { locale, focusMode, typewriterMode, formatted, panelOpen, panelTab } = usePreferences();
  const { view, failed, canUndo, canRedo } = useEditor();
  const [current, setCurrent] = useState(0);
  // Con el editor de emergencia, los botones no tendrían efecto.
  if (failed) return null;

  const run = (action: Action) => () => {
    if (!view) return; // Se está creando: dura menos de un fotograma.
    action.run(view);
    view.focus();
  };
  const groups = formatGroups(t, tableText(locale)).map((group) =>
    group.map((item): Item =>
      'actions' in item
        ? {
            ...item,
            items: item.actions.map((action) => ({ ...action, onSelect: run(action) })),
          }
        : { ...item, props: { onClick: run(item) } },
    ),
  );
  const history = [
    { label: t.toolbar.undo, icon: Undo2, keys: shortcut('Z'), run: undo, enabled: canUndo },
    { label: t.toolbar.redo, icon: Redo2, keys: shortcut('Shift+Z'), run: redo, enabled: canRedo },
  ].map(({ enabled, run: change, ...rest }) => ({
    ...rest,
    // Desactivado pero enfocable: así no se pierde el foco al agotar el historial.
    props: { 'aria-disabled': !enabled, onClick: () => enabled && view && change(view) },
  }));
  const modes = [
    {
      label: t.toolbar.formatted,
      icon: Type,
      props: {
        'aria-pressed': formatted,
        onClick: () => {
          setPreferences({ formatted: !formatted });
        },
      },
    },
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

  const help = [
    {
      label: t.cheatSheet,
      icon: BookOpen,
      props: {
        'aria-pressed': panelOpen && panelTab === 'cheatSheet',
        onClick: toggleCheatSheet,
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
      {[...groups, history, modes, help].map((group, position) => (
        <div key={position} className="toolbar-group">
          {group.map(({ label, icon: Icon, keys, props, items }: Item) => {
            const own = index++;
            const stop = {
              tabIndex: own === current ? 0 : -1,
              onFocus: () => {
                setCurrent(own);
              },
            };
            if (items) {
              return (
                <Menu
                  key={label}
                  label={label}
                  className="icon-button toolbar-menu"
                  items={items}
                  button={stop}
                >
                  <Icon {...ICON.button} />
                  <ChevronDown {...ICON.chip} />
                </Menu>
              );
            }
            return (
              <IconButton
                key={label}
                label={label}
                keys={keys}
                {...stop}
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
