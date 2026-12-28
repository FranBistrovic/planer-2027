import { useSettings } from '../data/settings'
import { isBackupDue } from '../domain/reminder'
import { needsAttention, useSync } from '../sync/controller'
import { useToday } from './useToday'

/** Razlog za točku uz Postavke. */
export function useSettingsNotice(): string | undefined {
  const today = useToday()
  const settings = useSettings()
  const sync = useSync()
  if (needsAttention(sync)) return 'Pogledaj sinkronizaciju'
  return settings && isBackupDue(today, settings) ? 'Vrijeme je za sigurnosnu kopiju' : undefined
}
