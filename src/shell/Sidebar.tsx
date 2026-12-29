import { Accessibility, FileText, Info, Settings } from 'lucide-react';
import { useI18n } from '../i18n';
import { ICON } from '../ui/icon';
import type { DialogName } from './dialogs';

export function Sidebar({ onOpen }: { onOpen: (dialog: DialogName) => void }) {
  const t = useI18n();
  const links = [
    { name: 'settings', label: t.settings, Icon: Settings },
    { name: 'accessibility', label: t.accessibility, Icon: Accessibility },
    { name: 'about', label: t.about, Icon: Info },
  ] as const;

  return (
    <div className="sidebar-content">
      <section aria-labelledby="sidebar-documents">
        <h2 id="sidebar-documents">{t.documents}</h2>
        <ul>
          <li className="sidebar-item sidebar-current" aria-current="true">
            <FileText {...ICON.button} />
            <span>{t.untitled}</span>
          </li>
        </ul>
      </section>
      <section className="sidebar-app" aria-labelledby="sidebar-app">
        <h2 id="sidebar-app">{t.application}</h2>
        <ul>
          {links.map(({ name, label, Icon }) => (
            <li key={name}>
              <button
                type="button"
                className="sidebar-item"
                aria-haspopup="dialog"
                onClick={() => {
                  onOpen(name);
                }}
              >
                <Icon {...ICON.button} />
                <span>{label}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
