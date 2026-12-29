import { useVaultI18n } from '../i18n/vault';
import { usePreferences } from '../state/preferences';
import { downloadEverything, extras } from './extras';

/** Solo donde hay service worker. */
export default function OfflineSettings() {
  const v = useVaultI18n();
  const { locale } = usePreferences();
  const state = extras.use();
  if (!state) return null;
  const { missing, total, downloading } = state;
  const megabytes = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(missing / 1e6);
  return (
    <section className="offline-settings">
      <h3>{v.offline}</h3>
      <p role="status">{missing === 0 ? v.offlineComplete : v.offlinePartial}</p>
      {downloading && missing > 0 && (
        <progress aria-label={v.offlinePending} value={(total - missing) / total} />
      )}
      {!downloading && missing > 0 && (
        <button type="button" className="button" onClick={() => void downloadEverything()}>
          {v.downloadAll(megabytes)}
        </button>
      )}
    </section>
  );
}
