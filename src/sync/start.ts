import { onSyncChanged } from '../documents/changes';
import { driveSettings, loadSyncState } from './state';

/** Con Drive desactivado no se descarga nada más, tampoco de Google. */
export async function startSync(): Promise<void> {
  onSyncChanged(() => void loadSyncState());
  await loadSyncState();
  const start = async () => {
    if (!driveSettings.get()?.enabled) return;
    const { startAutoSync } = await import('./controller');
    startAutoSync();
  };
  driveSettings.subscribe(() => void start().catch(() => undefined));
  await start();
}
