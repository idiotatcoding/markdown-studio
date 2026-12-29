import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { clearDatabase } from '../test/database';
import { connectDrive, saveSettings, syncNow, withoutSyncing } from './controller';
import { loadSyncState } from './state';

const CLIENT = '1.apps.googleusercontent.com';
const fetched = vi.fn(() => Promise.reject(new TypeError('sin red')));

beforeEach(async () => {
  await clearDatabase();
  vi.stubGlobal('fetch', fetched);
  vi.stubGlobal('google', {
    accounts: {
      oauth2: {
        initTokenClient: ({ callback }: { callback: (reply: object) => void }) => ({
          requestAccessToken: () => {
            callback({ access_token: 'abc', expires_in: 3600 });
          },
        }),
        hasGrantedAllScopes: () => true,
      },
    },
  });
  await loadSyncState();
});

afterEach(async () => {
  await saveSettings({ enabled: false });
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

it('mientras se resuelve un conflicto no sincroniza, y lo pedido entretanto se hace después', async () => {
  await saveSettings({ enabled: true, clientId: CLIENT });
  expect(await connectDrive()).toBeNull();
  await vi.waitFor(() => {
    expect(fetched).toHaveBeenCalled();
  });

  let during = -1;
  await withoutSyncing(async () => {
    fetched.mockClear();
    await syncNow();
    during = fetched.mock.calls.length;
  });
  expect(during).toBe(0);
  await vi.waitFor(() => {
    expect(fetched).toHaveBeenCalled();
  });
});

it('si la decisión falla, también se vuelve a sincronizar', async () => {
  await saveSettings({ enabled: true, clientId: CLIENT });
  await connectDrive();
  const failed = withoutSyncing(() => {
    fetched.mockClear();
    return Promise.reject(new Error('fallo'));
  });
  await expect(failed).rejects.toThrow('fallo');
  await vi.waitFor(() => {
    expect(fetched).toHaveBeenCalled();
  });
});
