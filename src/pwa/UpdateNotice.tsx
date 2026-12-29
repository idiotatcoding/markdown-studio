import { X } from 'lucide-react';
import { useState } from 'react';
import { useI18n } from '../i18n';
import { useVaultI18n } from '../i18n/vault';
import { notify } from '../state/notice';
import { ICON } from '../ui/icon';
import { IconButton } from '../ui/IconButton';
import { listenToLaunches } from './launch';
import { applyUpdate, startServiceWorker, updateReady } from './serviceWorker';

// Una vez por página, al descargarse este módulo.
startServiceWorker();
listenToLaunches();

export default function UpdateNotice() {
  const t = useI18n();
  const v = useVaultI18n();
  const ready = updateReady.use();
  const [working, setWorking] = useState(false);

  const update = async () => {
    setWorking(true);
    if (await applyUpdate()) return; // La página se recarga.
    setWorking(false);
    notify(v.cannotUpdate);
  };

  return (
    <div className="notice-region" role="status">
      {ready && (
        <div className="notice">
          <p>{v.updateReady}</p>
          <button type="button" className="button" disabled={working} onClick={() => void update()}>
            {v.update}
          </button>
          {/* La versión descargada se aplicará al cerrar todas las ventanas. */}
          <IconButton
            label={t.close}
            onClick={() => {
              updateReady.set(false);
            }}
          >
            <X {...ICON.header} />
          </IconButton>
        </div>
      )}
    </div>
  );
}
