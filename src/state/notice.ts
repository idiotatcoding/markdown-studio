import { useSyncExternalStore } from 'react';

const DURATION = 8000;

let message = '';
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

/** Aviso breve y no intrusivo. El siguiente sustituye al anterior. */
export function notify(next: string): void {
  clearTimeout(timer);
  message = next;
  if (next) {
    timer = setTimeout(() => {
      notify('');
    }, DURATION);
  }
  listeners.forEach((listener) => {
    listener();
  });
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const getNotice = (): string => message;

export function useNotice(): string {
  return useSyncExternalStore(subscribe, getNotice);
}
