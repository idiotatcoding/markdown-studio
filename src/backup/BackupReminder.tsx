import { useEffect, useState } from 'react';
import { attempt } from '../documents/writes';
import { onBackupChanged } from '../documents/changes';
import { saveState } from '../documents/session';
import { useVaultI18n } from '../i18n/vault';
import { openDialog } from '../state/dialog';
import { DAY } from '../state/time';
import { getReminder, isReminderDue, oldestPendingChange, setReminder } from './reminder';
import { dismissSafariNotice, safariNoticePending } from './safari';
import { downloadBackup, getBackupOptions } from './vault';

const CHECK_EVERY = 10 * 60 * 1000;

export default function BackupReminder() {
  const v = useVaultI18n();
  const [due, setDue] = useState(false);
  const [safari, setSafari] = useState(false);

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

  // Con el primer texto guardado: antes no hay nada que perder.
  const saved = saveState.use();
  useEffect(() => {
    if (saved.kind !== 'saved' || !safariNoticePending()) return;
    oldestPendingChange().then(
      (oldest) => {
        if (oldest !== null) setSafari(true);
      },
      () => undefined, // Se vuelve a comprobar al guardar.
    );
  }, [saved]);

  /** Con contraseña hay que escribirla: se abre la ventana. */
  const backUp = async () => {
    const { history, encrypted } = await getBackupOptions();
    if (encrypted) openDialog({ name: 'backup' });
    else await downloadBackup(history);
  };
  const closeSafari = () => {
    dismissSafariNotice();
    setSafari(false);
  };

  return (
    <div className="notice-region" role="status">
      {safari && (
        <div className="notice reminder">
          <p>{v.safariNotice}</p>
          <button
            type="button"
            className="button"
            onClick={() => void attempt(() => backUp().then(closeSafari))}
          >
            {v.backupNow}
          </button>
          <button type="button" className="button" onClick={closeSafari}>
            {v.understood}
          </button>
        </div>
      )}
      {due && !safari && (
        <div className="notice reminder">
          <p>{v.reminder}</p>
          <button type="button" className="button" onClick={() => void attempt(backUp)}>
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
