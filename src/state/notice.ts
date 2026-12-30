import { createStore } from './store';

const DURATION = 8000;

const notice = createStore('');
let timer: ReturnType<typeof setTimeout> | undefined;

/** Aviso breve y no intrusivo. El siguiente sustituye al anterior. */
export function notify(message: string): void {
  clearTimeout(timer);
  notice.set(message);
  if (!message) return;
  timer = setTimeout(() => {
    notice.set('');
  }, DURATION);
}

export const getNotice = notice.get;
export const useNotice = notice.use;
