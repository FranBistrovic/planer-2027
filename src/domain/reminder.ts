import { diffDays, toDateStr, type DateStr } from './dates'

export const BACKUP_DAYS = 30

/** Vrijeme je za novu kopiju 30 dana nakon zadnje, a ako je nema, nakon prvog korištenja. */
export const isBackupDue = (today: DateStr, { firstUsedAt, lastBackupAt }: { firstUsedAt?: number; lastBackupAt?: number }): boolean => {
  const since = lastBackupAt ?? firstUsedAt
  return since !== undefined && diffDays(toDateStr(new Date(since)), today) >= BACKUP_DAYS
}
