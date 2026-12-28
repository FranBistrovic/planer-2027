import { useSettings } from '../data/settings'
import { isBackupDue } from '../domain/reminder'
import { useToday } from './useToday'

export function useBackupDue() {
  const today = useToday()
  const settings = useSettings()
  return !!settings && isBackupDue(today, settings)
}
