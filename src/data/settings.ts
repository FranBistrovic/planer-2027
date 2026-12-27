import { db } from './db'
import { useLive } from './live'

async function loadSettings() {
  const [settings, beforeImport] = await Promise.all([db.settings.get('settings'), db.importBackup.get('importBackup')])
  return { name: settings?.name ?? '', lastBackupAt: settings?.lastBackupAt, beforeImportAt: beforeImport?.createdAt }
}

export const useSettings = () => useLive('postavke', loadSettings)

/** Prazno ime uklanja se iz zapisa, pa pozdrav ostaje bez njega. */
export const saveName = (name: string) =>
  db.settings.update('settings', { name: name.trim() || undefined, updatedAt: Date.now() })
