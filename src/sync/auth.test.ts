import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { connect, forgetToken, readToken, revoke } from './auth';

const CLIENT = '1.apps.googleusercontent.com';

interface Reply {
  access_token?: string;
  expires_in?: number;
  error?: string;
}

let reply: Reply | { type: string };
let granted = true;
let successful = true;
let scope = '';
const revoked: string[] = [];
const prompts: string[] = [];

const initTokenClient = (config: {
  client_id: string;
  scope: string;
  callback: (response: Reply) => void;
  error_callback: (error: { type: string }) => void;
}) => ({
  requestAccessToken: ({ prompt }: { prompt: string }) => {
    prompts.push(prompt);
    scope = config.scope;
    if ('type' in reply) config.error_callback(reply);
    else config.callback(reply);
  },
});

beforeEach(() => {
  reply = { access_token: 'abc', expires_in: 3600 };
  granted = true;
  successful = true;
  revoked.length = 0;
  prompts.length = 0;
  vi.stubGlobal('google', {
    accounts: {
      oauth2: {
        initTokenClient,
        hasGrantedAllScopes: () => granted,
        revoke: (token: string, done: (response: { successful: boolean }) => void) => {
          revoked.push(token);
          done({ successful });
        },
      },
    },
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

describe('acceso a Google', () => {
  it('guarda el token solo en la pestaña y pide el permiso mínimo', async () => {
    expect(await connect(CLIENT, true)).toBeNull();
    expect(readToken(CLIENT)?.value).toBe('abc');
    expect(scope).toBe('https://www.googleapis.com/auth/drive.file');
    expect(prompts).toEqual(['select_account']);
    expect(JSON.stringify(localStorage)).not.toContain('abc');
  });

  it('no usa un token caducado, a punto de caducar ni de otro cliente', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    await connect(CLIENT, false);
    expect(readToken('otro')).toBeNull();
    vi.setSystemTime(Date.now() + 58 * 60_000);
    expect(readToken(CLIENT)).not.toBeNull();
    vi.setSystemTime(Date.now() + 90_000);
    expect(readToken(CLIENT)).toBeNull();
    sessionStorage.setItem('markdown-studio:drive-token', '{');
    expect(readToken(CLIENT)).toBeNull();
  });

  it('explica por qué no se ha conectado', async () => {
    reply = { type: 'popup_failed_to_open' };
    expect(await connect(CLIENT, true)).toBe('popup');
    reply = { type: 'popup_closed' };
    expect(await connect(CLIENT, true)).toBe('closed');
    reply = { error: 'access_denied' };
    expect(await connect(CLIENT, true)).toBe('denied');
    reply = { access_token: 'abc', expires_in: 3600 };
    granted = false; // La casilla del permiso, sin marcar.
    expect(await connect(CLIENT, true)).toBe('denied');
    expect(readToken(CLIENT)).toBeNull();
  });

  it('al desconectar retira el permiso y olvida el token', async () => {
    await connect(CLIENT, true);
    expect(await revoke(CLIENT)).toBe(true);
    expect(revoked).toEqual(['abc']);
    expect(readToken(CLIENT)).toBeNull();
  });

  it('no da por retirado el permiso si Google lo rechaza o ya no hay token', async () => {
    await connect(CLIENT, true);
    successful = false;
    expect(await revoke(CLIENT)).toBe(false);
    expect(readToken(CLIENT)).toBeNull();
    forgetToken();
    expect(await revoke(CLIENT)).toBe(false);
    expect(revoked).toHaveLength(1);
  });
});
