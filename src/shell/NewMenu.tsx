import { BookOpen, File, FileUp, FolderUp, Newspaper, Plus, SquareTerminal } from 'lucide-react';
import { type Ref, useRef } from 'react';
import { createDocument, type NewDocumentKind } from '../documents/actions';
import { filters } from '../documents/filters';
import { importFromPicker } from '../documents/importing';
import { useI18n } from '../i18n';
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

  const create = (kind: NewDocumentKind) => () => {
    void createDocument(kind, filters.get().folder ?? '').then(onNavigate);
  };
  const items: MenuItem[] = [
    { label: t.blank, icon: File, onSelect: create('blank') },
    { label: t.templates.guide, icon: BookOpen, onSelect: create('guide') },
    { label: t.templates.blog, icon: Newspaper, onSelect: create('blog') },
    { label: t.templates.readme, icon: SquareTerminal, onSelect: create('readme') },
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
