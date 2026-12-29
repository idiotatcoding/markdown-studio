import { useEffect, useId, useState } from 'react';
import { attempt } from '../documents/actions';
import { useVaultI18n } from '../i18n/vault';
import type { BackupReminderSettings } from '../types';
import { getReminder, MAX_INTERVAL, setReminder } from './reminder';

export default function ReminderSettings() {
  const v = useVaultI18n();
  const id = useId();
  const [settings, setSettings] = useState<BackupReminderSettings | null>(null);
  useEffect(() => {
    getReminder().then(setSettings, () => undefined);
  }, []);
  if (!settings) return null;

  const update = (patch: Partial<BackupReminderSettings>) => {
    setSettings({ ...settings, ...patch });
    void attempt(() => setReminder(patch));
  };
  return (
    <div className="fields">
      <label htmlFor={`${id}-enabled`}>{v.reminderEnabled}</label>
      <input
        id={`${id}-enabled`}
        type="checkbox"
        checked={settings.enabled}
        onChange={(event) => {
          update({ enabled: event.target.checked });
        }}
      />
      <label htmlFor={`${id}-days`}>{v.reminderInterval}</label>
      <select
        id={`${id}-days`}
        className="select"
        disabled={!settings.enabled}
        value={settings.intervalDays}
        onChange={(event) => {
          update({ intervalDays: Number(event.target.value) });
        }}
      >
        {Array.from({ length: MAX_INTERVAL }, (_, index) => (
          <option key={index} value={index + 1}>
            {v.days(index + 1)}
          </option>
        ))}
      </select>
    </div>
  );
}
