import type { Locale, Timestamp } from '../types';

export const MINUTE = 60_000;
export const DAY = 24 * 60 * MINUTE;

/** "hace 5 minutos". Por debajo de un minuto, null. */
export function timeAgo(at: Timestamp, now: number, locale: Locale): string | null {
  const minutes = Math.floor((now - at) / MINUTE);
  if (minutes < 1) return null;
  const format = new Intl.RelativeTimeFormat(locale, { style: 'short' });
  if (minutes < 60) return format.format(-minutes, 'minute');
  if (minutes < 24 * 60) return format.format(-Math.floor(minutes / 60), 'hour');
  return format.format(-Math.floor(minutes / 60 / 24), 'day');
}
