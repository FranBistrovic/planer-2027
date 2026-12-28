import { db } from './db'
import { useLive } from './live'
import type { Settings } from './types'

async function loadSettings() {
  const [settings, beforeImport] = await Promise.all([db.settings.get('settings'), db.importBackup.get('importBackup')])
  return {
    name: settings?.name ?? '',
    theme: settings?.theme ?? 'sustav',
    reduceTransparency: settings?.reduceTransparency ?? false,
    firstUsedAt: settings?.firstUsedAt,
    lastBackupAt: settings?.lastBackupAt,
    beforeImportAt: beforeImport?.createdAt,
  }
}

export const useSettings = () => useLive('postavke', loadSettings)

/** Prazno ime uklanja se iz zapisa, pa pozdrav ostaje bez njega. */
export const saveName = (name: string) =>
  db.settings.update('settings', { name: name.trim() || undefined, updatedAt: Date.now() })

export type Look = Pick<Settings, 'theme' | 'reduceTransparency'>

export const saveLook = (look: Partial<Look>) => db.settings.update('settings', { ...look, updatedAt: Date.now() })
