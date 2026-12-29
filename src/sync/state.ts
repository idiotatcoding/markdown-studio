import { onSyncChanged } from '../documents/changes';
import { createStore } from '../state/store';
import { openDatabase } from '../storage/database';
import type { DriveSettings, SyncConflict, SyncStatus } from '../types';

/** Lo mínimo que necesita la interfaz al arrancar. El resto de `src/sync` se descarga al usarlo. */
export const SETTINGS_KEY = 'drive-settings';
export const CONFLICTS_KEY = 'sync-conflicts';
export const DEFAULT_FOLDER = 'markdown-studio';

export const driveSettings = createStore<DriveSettings | null>(null);
export const syncStatus = createStore<SyncStatus>({ kind: 'disconnected' });
export const syncConflicts = createStore<readonly SyncConflict[]>([]);

export function parseSettings(raw: unknown): DriveSettings {
  const stored = (typeof raw === 'object' && raw !== null ? raw : {}) as Partial<
    Record<string, unknown>
  >;
  const { enabled, clientId, folderName, autoSync, lastSyncAt } = stored;
  return {
    enabled: enabled === true,
    clientId: typeof clientId === 'string' ? clientId : '',
    folderName: typeof folderName === 'string' && folderName ? folderName : DEFAULT_FOLDER,
    autoSync: autoSync !== false,
    ...(typeof lastSyncAt === 'number' ? { lastSyncAt } : {}),
  };
}

/** Nombre para mostrar: el de aquí o, si no queda copia, el que tenía en Drive. */
export function conflictName(
  conflict: SyncConflict,
  names: readonly { id: string; nombre: string }[],
): string {
  const remote = conflict.kind === 'version' ? conflict.remote : conflict.remotes[0];
  return names.find(({ id }) => id === conflict.docId)?.nombre ?? remote?.meta.nombre ?? '';
}

/** Lee de IndexedDB lo que haya cambiado esta u otra pestaña. */
export async function loadSyncState(): Promise<void> {
  const db = await openDatabase();
  const [settings, conflicts] = await Promise.all([
    db.get('meta', SETTINGS_KEY),
    db.get('meta', CONFLICTS_KEY),
  ]);
  driveSettings.set(parseSettings(settings?.value));
  syncConflicts.set((conflicts?.value as SyncConflict[] | undefined) ?? []);
}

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
