import { useEffect, useState } from 'react';
import { useI18n } from '../i18n';
import { useSyncI18n } from '../i18n/sync';
import { loadIdentity } from './auth';
import { connectDrive } from './controller';
import { driveSettings } from './state';

/** El permiso de Google dura una hora. Sin este aviso, solo se vería en la barra lateral. */
export default function ReconnectNotice() {
  const t = useI18n();
  const s = useSyncI18n();
  const settings = driveSettings.use();
  const [closed, setClosed] = useState(false);
  const [message, setMessage] = useState('');
  // La ventana de Google debe abrirse en la misma pulsación: su script tiene que estar ya cargado.
  useEffect(() => {
    loadIdentity().catch(() => undefined); // Al pulsar se vuelve a intentar y se explica.
  }, []);

  // Quien todavía no ha terminado de conectar lo hace desde los ajustes.
  if (closed || settings?.lastSyncAt === undefined) return null;
  const reconnect = () => {
    setMessage('');
    void connectDrive().then((error) => {
      if (error) setMessage(s.connectErrors[error]);
    });
  };
  return (
    <div className="notice-region" role="status">
      <div className="notice reminder">
        <p>{message || s.expiredNotice}</p>
        <button type="button" className="button" onClick={reconnect}>
          {s.reconnect}
        </button>
        <button
          type="button"
          className="button"
          onClick={() => {
            setClosed(true);
          }}
        >
          {t.close}
        </button>
      </div>
    </div>
  );
}
