import { X } from 'lucide-react';
import { useI18n } from '../i18n';
import { notify, useNotice } from '../state/notice';
import { IconButton } from './IconButton';
import { ICON } from './icon';

/** La región existe siempre: los lectores de pantalla solo anuncian los cambios dentro de ella. */
export function Notice() {
  const t = useI18n();
  const message = useNotice();
  return (
    <div className="notice-region" role="status">
      {message && (
        <div className="notice">
          <p>{message}</p>
          <IconButton
            label={t.close}
            onClick={() => {
              notify('');
            }}
          >
            <X {...ICON.header} />
          </IconButton>
        </div>
      )}
    </div>
  );
}
