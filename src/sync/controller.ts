import { announceBackup, announceDocuments, announceSync } from '../documents/changes';
import { flush, session } from '../documents/session';
import { dictionaries } from '../i18n';
import { syncDictionaries } from '../i18n/sync';
import { isDraftDirty } from '../state/draft';
import { logFailure } from '../state/log';
import { notify } from '../state/notice';
import { getPreferences } from '../state/preferences';
import { announceAssets } from '../storage/assets';
import { openDatabase } from '../storage/database';
import { announceThemes } from '../themes/library';
import type { DocumentId, DriveSettings, SyncFailure } from '../types';
import { connect, type ConnectError, forgetToken, readToken, revoke } from './auth';
import { Drive } from './drive';
import { Synchronizer, type SyncResult } from './engine';
import { SyncError } from './remote';
import { CONFLICTS_KEY, driveSettings, loadSyncState, syncStatus } from './state';
import { getLink, setLink, updateSettings } from './store';

export const AUTO_SYNC_EVERY = 5 * 60 * 1000;
/** Repeticiones seguidas si algo cambia mientras se sincroniza. */
const MAX_PASSES = 3;
const LOCK = 'markdown-studio:sync';

/** Decisiones sobre conflictos a medio aplicar, y si alguien ha pedido sincronizar entretanto. */
let deciding = 0;
let requested = false;

let running: { abort: AbortController; done: Promise<void> } | null = null;

/** Una sola pestaña a la vez. Con `wait: false`, si otra está en ello no se hace nada. */
async function withSyncLock(work: () => Promise<void>, wait: boolean): Promise<void> {
  const locks = (navigator as { locks?: LockManager }).locks;
  if (!locks) {
    await work();
    return;
  }
  await locks.request(LOCK, { ifAvailable: !wait }, async (lock) => {
    if (lock) await work();
  });
}

const isBusy = (id: DocumentId): boolean => session.get().doc?.id === id && isDraftDirty();

/** Estado cuando no hay nada en marcha. */
function restingStatus({ enabled, clientId }: DriveSettings): void {
  if (!enabled || !clientId) syncStatus.set({ kind: 'disconnected' });
  else if (readToken(clientId)) syncStatus.set({ kind: 'idle' });
  else syncStatus.set({ kind: 'paused', reason: 'token-expired' });
}

async function publishResult(result: SyncResult): Promise<void> {
  const { changed, removed, images, themes } = result;
  if (themes) await announceThemes();
  await announceDocuments(changed);
  announceAssets(images);
  await loadSyncState();
  announceSync();
  announceBackup();
  const t = syncDictionaries[getPreferences().locale];
  if (removed.length > 0) notify(t.removedElsewhere(removed));
}

async function perform(settings: DriveSettings, signal: AbortSignal): Promise<void> {
  const token = readToken(settings.clientId);
  if (!token) throw new SyncError('token');
  syncStatus.set({ kind: 'syncing', done: 0, total: 0 });
  // Lo que se está escribiendo también cuenta como cambio de este dispositivo.
  await flush();
  const drive = new Drive({ token: token.value, signal });
  const account = await drive.account();
  const link = await getLink();
  const known = link?.account === account ? link.folderId : undefined;
  const folderId = await drive.folder(settings.folderName, known);
  await setLink({ account, folderId });

  const { locale } = getPreferences();
  let failed = 0;
  for (let pass = 1, again = true; again && pass <= MAX_PASSES; pass++) {
    const stored = await (await openDatabase()).get('meta', CONFLICTS_KEY);
    const synchronizer = new Synchronizer({
      remote: drive.remote(folderId),
      signal,
      conflicts: (stored?.value as SyncResult['conflicts'] | undefined) ?? [],
      isBusy,
      names: { untitled: dictionaries[locale].untitled, copy: dictionaries[locale].conflictCopy },
      onProgress: (done, total) => {
        syncStatus.set({ kind: 'syncing', done, total });
      },
    });
    try {
      ({ again, failed } = await synchronizer.run());
    } finally {
      // Lo que se haya cambiado aquí se muestra aunque se haya cortado a la mitad.
      await publishResult(synchronizer.result());
    }
  }
  if (failed > 0) {
    syncStatus.set({ kind: 'error', reason: 'unexpected', failed });
    return;
  }
  driveSettings.set(await updateSettings({ lastSyncAt: Date.now() }));
  announceSync();
  syncStatus.set({ kind: 'idle' });
}

function reportFailure(error: unknown, settings: DriveSettings): void {
  const kind = error instanceof SyncError ? error.kind : 'unexpected';
  if (error instanceof DOMException && error.name === 'AbortError') {
    restingStatus(settings);
  } else if (kind === 'token') {
    forgetToken();
    syncStatus.set({ kind: 'paused', reason: 'token-expired' });
  } else if (kind === 'offline') {
    syncStatus.set({ kind: 'paused', reason: 'offline' });
  } else {
    logFailure('sync', error);
    const reason: SyncFailure = kind === 'missing' ? 'unexpected' : kind;
    syncStatus.set({ kind: 'error', reason });
  }
}

/** Sincroniza ya. Si ya hay una en marcha, espera a que termine. */
export function syncNow(): Promise<void> {
  if (deciding > 0) {
    requested = true;
    return Promise.resolve();
  }
  if (running) return running.done;
  const settings = driveSettings.get();
  if (!settings?.enabled || !settings.clientId) return Promise.resolve();
  if (!navigator.onLine) {
    syncStatus.set({ kind: 'paused', reason: 'offline' });
    return Promise.resolve();
  }
  const abort = new AbortController();
  const work = async () => {
    try {
      await perform(settings, abort.signal);
    } catch (error) {
      reportFailure(error, settings);
    }
  };
  const done = withSyncLock(work, false).finally(() => {
    running = null;
  });
  running = { abort, done };
  return done;
}

async function stop(): Promise<void> {
  running?.abort.abort();
  await running?.done;
}

/**
 * Para las decisiones sobre conflictos: ninguna sincronización, tampoco de otra pestaña, puede estar
 * trabajando con los datos de antes. Después se vuelve a sincronizar.
 */
export async function withoutSyncing<T>(work: () => Promise<T>): Promise<T> {
  let result: { value: T } | undefined;
  deciding++;
  try {
    await stop();
    await withSyncLock(async () => {
      result = { value: await work() };
    }, true);
    await loadSyncState();
    announceSync();
  } finally {
    deciding--;
    const { kind } = syncStatus.get();
    if (requested || kind === 'idle' || kind === 'error') {
      requested = false;
      void syncNow();
    }
  }
  return (result as { value: T }).value;
}

/** Descarga un texto de Drive para resolver un conflicto. */
export async function downloadFromDrive(fileIds: string[]): Promise<string[]> {
  const settings = driveSettings.get();
  const token = settings && readToken(settings.clientId);
  const link = await getLink();
  if (!token || !link) throw new SyncError('token');
  const remote = new Drive({ token: token.value, signal: AbortSignal.timeout(60_000) }).remote(
    link.folderId,
  );
  return Promise.all(fileIds.map((id) => remote.download(id)));
}

export async function connectDrive(): Promise<ConnectError | null> {
  const settings = driveSettings.get();
  if (!settings) return 'denied';
  const error = await connect(settings.clientId, (await getLink()) === undefined);
  if (error) return error;
  syncStatus.set({ kind: 'idle' });
  void syncNow();
  return null;
}

/** Los documentos se quedan en los dos sitios. Devuelve false si Google no ha retirado el permiso. */
export async function disconnectDrive(): Promise<boolean> {
  await stop();
  const { clientId = '', lastSyncAt } = driveSettings.get() ?? {};
  // Si nunca se llegó a conectar, no hay permiso que retirar.
  const connected = lastSyncAt !== undefined || readToken(clientId) !== null;
  const revoked = !connected || (await revoke(clientId));
  driveSettings.set(await updateSettings({ enabled: false }));
  syncStatus.set({ kind: 'disconnected' });
  announceSync();
  return revoked;
}

export async function saveSettings(patch: Partial<DriveSettings>): Promise<void> {
  const before = driveSettings.get();
  const next = await updateSettings(patch);
  driveSettings.set(next);
  announceSync();
  const changed = before?.clientId !== next.clientId || before.folderName !== next.folderName;
  if (changed || !next.enabled) await stop();
  if (before && before.folderName !== next.folderName) await forgetFolder();
  if (syncStatus.get().kind !== 'syncing') restingStatus(next);
}

/** Con otro nombre se busca o se crea otra carpeta. */
async function forgetFolder(): Promise<void> {
  const link = await getLink();
  if (link) await setLink({ ...link, folderId: '' });
}

let started = false;

/** Sincronización automática mientras la aplicación está abierta y conectada. */
export function startAutoSync(): void {
  if (started) return;
  started = true;
  const refresh = () => {
    const settings = driveSettings.get();
    // Otra pestaña puede haber conectado, desconectado o cambiado los ajustes.
    const { kind } = syncStatus.get();
    const off = !settings?.enabled || !settings.clientId;
    if (settings && kind !== 'syncing' && off === (kind !== 'disconnected')) restingStatus(settings);
  };
  refresh();
  driveSettings.subscribe(refresh);
  const attempt = () => {
    const current = driveSettings.get();
    const { kind } = syncStatus.get();
    if (!current?.enabled || kind === 'syncing' || kind === 'disconnected') return;
    if (!readToken(current.clientId)) {
      syncStatus.set({ kind: 'paused', reason: 'token-expired' });
    } else if (current.autoSync) void syncNow();
  };
  setInterval(attempt, AUTO_SYNC_EVERY);
  addEventListener('online', attempt);
  attempt();
}
