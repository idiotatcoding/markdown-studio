import { Columns2, Eye, PenLine } from 'lucide-react';
import { useI18n } from '../i18n';
import { setPreferences } from '../state/preferences';
import type { ViewMode } from '../types';
import { ICON } from '../ui/icon';

export function ViewModeControl({ mode, allowSplit }: { mode: ViewMode; allowSplit: boolean }) {
  const t = useI18n();
  const options = [
    { value: 'editor', label: t.viewEditor, Icon: PenLine },
    { value: 'preview', label: t.viewPreview, Icon: Eye },
    ...(allowSplit ? [{ value: 'split', label: t.viewSplit, Icon: Columns2 } as const] : []),
  ] as const;

  return (
    <fieldset className="segmented">
      <legend className="visually-hidden">{t.viewMode}</legend>
      {options.map(({ value, label, Icon }) => (
        <label key={value}>
          <input
            type="radio"
            name="view-mode"
            className="visually-hidden"
            checked={mode === value}
            onChange={() => {
              setPreferences({ viewMode: value });
            }}
          />
          <Icon {...ICON.button} />
          <span>{label}</span>
        </label>
      ))}
    </fieldset>
  );
}
