import { announceBackup } from '../documents/changes';
import { openDatabase, pendingRange, read, write } from '../storage/database';
import type { BackupReminderSettings, PendingChange, Timestamp } from '../types';

export const DAY = 24 * 60 * 60 * 1000;
export const MAX_INTERVAL = 30;
const KEY = 'backup-reminder';
const DEFAULT: BackupReminderSettings = { enabled: true, intervalDays: 1 };

export function parseReminder(raw: unknown): BackupReminderSettings {
  if (typeof raw !== 'object' || raw === null) return DEFAULT;
  const { enabled, intervalDays, snoozedUntil } = raw as Partial<Record<string, unknown>>;
  const days = Math.round(Number(intervalDays));
  return {
    enabled: typeof enabled === 'boolean' ? enabled : DEFAULT.enabled,
    intervalDays: days >= 1 && days <= MAX_INTERVAL ? days : DEFAULT.intervalDays,
    ...(Number.isFinite(snoozedUntil) ? { snoozedUntil: Number(snoozedUntil) } : {}),
  };
}

export const getReminder = async (): Promise<BackupReminderSettings> =>
  parseReminder((await (await openDatabase()).get('meta', KEY))?.value);

export async function setReminder(patch: Partial<BackupReminderSettings>): Promise<void> {
  await write(async (tx) => {
    const meta = tx.objectStore('meta');
    const value = { ...parseReminder((await meta.get(KEY))?.value), ...patch };
    await meta.put({ key: KEY, value });
  });
  announceBackup();
}

/** Fecha del cambio más antiguo que no está respaldado, o null si no hay ninguno. */
export const oldestPendingChange = (): Promise<Timestamp | null> =>
  read(async (tx) => {
    const records = await tx.objectStore('meta').getAll(pendingRange());
    const dates = records.map(({ value }) => (value as PendingChange).since);
    return dates.length > 0 ? Math.min(...dates) : null;
  });

export function isReminderDue(
  { enabled, intervalDays, snoozedUntil = 0 }: BackupReminderSettings,
  oldest: Timestamp | null,
  now: Timestamp,
): boolean {
  if (!enabled || oldest === null) return false;
  // Si el reloj se atrasó, un aplazamiento de más de un día no es real.
  const snoozed = now < snoozedUntil && snoozedUntil - now <= DAY;
  return !snoozed && now - oldest >= intervalDays * DAY;
}
