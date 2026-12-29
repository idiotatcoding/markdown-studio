import { useEffect, useState } from 'react';
import { attempt } from '../documents/actions';
import { onBackupChanged } from '../documents/changes';
import { useVaultI18n } from '../i18n/vault';
import { DAY, getReminder, isReminderDue, oldestPendingChange, setReminder } from './reminder';
import { downloadBackup } from './vault';

const CHECK_EVERY = 10 * 60 * 1000;

export default function BackupReminder() {
  const v = useVaultI18n();
  const [due, setDue] = useState(false);

  useEffect(() => {
    let current = true;
    const check = () => {
      Promise.all([getReminder(), oldestPendingChange()]).then(
        ([settings, oldest]) => {
          if (current) setDue(isReminderDue(settings, oldest, Date.now()));
        },
        () => undefined, // Se vuelve a comprobar dentro de un rato.
      );
    };
    check();
    const timer = setInterval(check, CHECK_EVERY);
    const stop = onBackupChanged(check);
    document.addEventListener('visibilitychange', check);
    return () => {
      current = false;
      clearInterval(timer);
      stop();
      document.removeEventListener('visibilitychange', check);
    };
  }, []);

  return (
    <div className="notice-region reminder-region" role="status">
      {due && (
        <div className="notice reminder">
          <p>{v.reminder}</p>
          <button type="button" className="button" onClick={() => void attempt(downloadBackup)}>
            {v.backupNow}
          </button>
          <button
            type="button"
            className="button"
            onClick={() => void attempt(() => setReminder({ snoozedUntil: Date.now() + DAY }))}
          >
            {v.snooze}
          </button>
        </div>
      )}
    </div>
  );
}
