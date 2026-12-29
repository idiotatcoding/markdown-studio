import type { Timestamp } from '../types';
import { SyncError } from './remote';

const SCRIPT = 'https://accounts.google.com/gsi/client';
const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const TOKEN_KEY = 'markdown-studio:drive-token';
/** Se deja de usar un poco antes de que caduque, para no empezar algo que no se pueda terminar. */
const MARGIN = 60_000;

interface TokenResponse {
  access_token?: string;
  /** Segundos. */
  expires_in?: number | string;
  error?: string;
}

/** Lo que se usa de Google Identity Services. */
interface GoogleIdentity {
  initTokenClient: (config: {
    client_id: string;
    scope: string;
    include_granted_scopes: boolean;
    callback: (response: TokenResponse) => void;
    error_callback: (error: { type: string }) => void;
  }) => { requestAccessToken: (options: { prompt: string }) => void };
  hasGrantedAllScopes: (response: TokenResponse, scope: string) => boolean;
  revoke: (token: string, done: (response: { successful: boolean }) => void) => void;
}

const identity = (): GoogleIdentity | undefined =>
  (window as { google?: { accounts?: { oauth2?: GoogleIdentity } } }).google?.accounts?.oauth2;

let loading: Promise<GoogleIdentity> | null = null;

/** El script de Google se descarga solo al usar la sincronización. */
export function loadIdentity(): Promise<GoogleIdentity> {
  loading ??= new Promise<GoogleIdentity>((resolve, reject) => {
    const ready = identity();
    if (ready) {
      resolve(ready);
      return;
    }
    const script = document.createElement('script');
    script.src = SCRIPT;
    script.async = true;
    script.onload = () => {
      const loaded = identity();
      if (loaded) resolve(loaded);
      else reject(new SyncError('network'));
    };
    script.onerror = () => {
      script.remove();
      reject(new SyncError(navigator.onLine ? 'network' : 'offline'));
    };
    document.head.append(script);
  }).catch((error: unknown) => {
    loading = null; // Se puede reintentar.
    throw error;
  });
  return loading;
}

interface Token {
  value: string;
  expiresAt: Timestamp;
  /** Un token de otro `clientId` no vale tras cambiarlo. */
  clientId: string;
}

/** El de esta pestaña, si sigue siendo válido. */
export function readToken(clientId: string): Token | null {
  try {
    const token = JSON.parse(sessionStorage.getItem(TOKEN_KEY) ?? 'null') as Token | null;
    if (!token || token.clientId !== clientId || token.expiresAt - MARGIN <= Date.now()) return null;
    return token;
  } catch {
    return null;
  }
}

export function forgetToken(): void {
  try {
    sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    // Almacenamiento bloqueado: tampoco se había guardado.
  }
}

export type ConnectError = 'popup' | 'closed' | 'denied' | 'network';

/**
 * Abre la ventana de Google. Hay que llamarla desde una pulsación, o el navegador la bloquea.
 * Devuelve null si se ha conectado.
 */
export async function connect(clientId: string, first: boolean): Promise<ConnectError | null> {
  let google: GoogleIdentity;
  try {
    google = await loadIdentity();
  } catch {
    return 'network';
  }
  return new Promise((resolve) => {
    google
      .initTokenClient({
        client_id: clientId,
        scope: SCOPE,
        include_granted_scopes: false,
        callback: (response) => {
          const { access_token: value, expires_in: seconds } = response;
          // La persona puede desmarcar el permiso y continuar.
          if (!value || response.error || !google.hasGrantedAllScopes(response, SCOPE)) {
            resolve('denied');
            return;
          }
          const expiresAt = Date.now() + Number(seconds) * 1000;
          try {
            sessionStorage.setItem(
              TOKEN_KEY,
              JSON.stringify({ value, expiresAt, clientId } satisfies Token),
            );
            resolve(null);
          } catch {
            resolve('denied');
          }
        },
        error_callback: ({ type }) => {
          resolve(type === 'popup_closed' ? 'closed' : 'popup');
        },
      })
      .requestAccessToken({ prompt: first ? 'select_account' : '' });
  });
}

/**
 * Retira el permiso en Google y devuelve si lo ha confirmado. Hace falta un token válido: sin él, el
 * permiso sigue en la cuenta aunque ya no se pueda usar desde aquí.
 */
export async function revoke(clientId: string): Promise<boolean> {
  const token = readToken(clientId);
  forgetToken();
  if (!token) return false;
  try {
    const google = await loadIdentity();
    return await new Promise((resolve) => {
      const timer = setTimeout(() => {
        resolve(false);
      }, 10_000);
      google.revoke(token.value, ({ successful }) => {
        clearTimeout(timer);
        resolve(successful);
      });
    });
  } catch {
    return false;
  }
}
