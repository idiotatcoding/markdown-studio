import { File, FileUp, FolderUp, LayoutTemplate, Plus } from 'lucide-react';
import { type Ref, useRef } from 'react';
import { createDocument } from '../documents/actions';
import { filters } from '../documents/filters';
import { importFromPicker } from '../documents/importing';
import { useI18n } from '../i18n';
import { openDialog } from '../state/dialog';
import { ICON } from '../ui/icon';
import { Menu, type MenuItem } from '../ui/Menu';

interface FileInputProps {
  ref: Ref<HTMLInputElement>;
  label: string;
  directory?: boolean;
  onNavigate: () => void;
}

function FileInput({ ref, label, directory = false, onNavigate }: FileInputProps) {
  return (
    <input
      ref={ref}
      type="file"
      hidden
      multiple
      accept=".md,.markdown,.zip"
      aria-label={label}
      {...(directory ? { webkitdirectory: '' } : {})}
      onChange={(event) => {
        const chosen = [...(event.target.files ?? [])];
        event.target.value = ''; // Permite volver a elegir lo mismo.
        void importFromPicker(chosen).then(onNavigate);
      }}
    />
  );
}

export function NewMenu({ onNavigate }: { onNavigate: () => void }) {
  const t = useI18n();
  const files = useRef<HTMLInputElement>(null);
  const folder = useRef<HTMLInputElement>(null);

  const items: MenuItem[] = [
    {
      label: t.blank,
      icon: File,
      onSelect: () => void createDocument('blank', filters.get().folder ?? '').then(onNavigate),
    },
    {
      label: t.fromTemplate,
      icon: LayoutTemplate,
      onSelect: () => {
        onNavigate();
        openDialog({ name: 'templates' });
      },
    },
    { label: t.importFiles, icon: FileUp, onSelect: () => files.current?.click() },
    { label: t.importFolder, icon: FolderUp, onSelect: () => folder.current?.click() },
  ];
  return (
    <>
      <Menu className="new-button" items={items}>
        <Plus {...ICON.button} />
        <span>{t.newDocument}</span>
      </Menu>
      <FileInput ref={files} label={t.importFiles} onNavigate={onNavigate} />
      <FileInput ref={folder} label={t.importFolder} onNavigate={onNavigate} directory />
    </>
  );
}
