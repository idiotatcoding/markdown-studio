import {
  ArrowDownAZ,
  CalendarPlus,
  Clock,
  EllipsisVertical,
  FoldVertical,
  FolderTree,
  ListChecks,
  UnfoldVertical,
} from 'lucide-react';
import { selection } from '../documents/selection';
import { useVaultI18n } from '../i18n/vault';
import { setPreferences, usePreferences } from '../state/preferences';
import type { ListOrder } from '../types';
import { ICON } from '../ui/icon';
import { Menu, type MenuItem } from '../ui/Menu';

const ORDERS = { modified: Clock, created: CalendarPlus, name: ArrowDownAZ } as const;

/** Orden, carpetas y selección. `folders`: las que hay en la lista. */
export default function ListOptions({ folders }: { folders: readonly string[] }) {
  const v = useVaultI18n();
  const { order, folderTree, closedFolders } = usePreferences();
  const someOpen = folders.some((folder) => !closedFolders.includes(folder));
  const items: MenuItem[] = [
    ...(Object.keys(ORDERS) as ListOrder[]).map((name) => ({
      label: v.orders[name],
      icon: ORDERS[name],
      checked: name === order,
      onSelect: () => {
        setPreferences({ order: name });
      },
    })),
    ...(folders.length > 0
      ? [
          {
            label: v.folderTree,
            icon: FolderTree,
            checked: folderTree,
            onSelect: () => {
              setPreferences({ folderTree: !folderTree });
            },
          },
        ]
      : []),
    ...(folders.length > 0 && folderTree
      ? [
          {
            label: someOpen ? v.closeFolders : v.openFolders,
            icon: someOpen ? FoldVertical : UnfoldVertical,
            onSelect: () => {
              setPreferences({ closedFolders: someOpen ? folders : [] });
            },
          },
        ]
      : []),
    {
      label: v.selectMany,
      icon: ListChecks,
      onSelect: () => {
        selection.set(new Set());
      },
    },
  ];
  return (
    <Menu label={v.listOptions} className="icon-button" items={items}>
      <EllipsisVertical {...ICON.button} />
    </Menu>
  );
}
