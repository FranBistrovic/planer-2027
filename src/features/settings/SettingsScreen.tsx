import { useState } from 'react'
import { Button } from '../../ui/Button'
import { GlassCard } from '../../ui/GlassCard'
import { ScreenHeader } from '../../ui/ScreenHeader'
import { BackupSettings } from './BackupSettings'
import { CategorySettings } from './CategorySettings'
import { GoalSettings } from './GoalSettings'
import { LookSettings } from './LookSettings'
import { MedicationSettings } from './MedicationSettings'
import { NameSettings } from './NameSettings'
import { SyncSettings } from './SyncSettings'
import { isAvailable } from '../../sync/controller'
import { checkForUpdate, type UpdateResult } from '../../ui/updates'

const MESSAGES: Record<UpdateResult | 'checking', string> = {
  checking: 'Provjeravam…',
  current: 'Imaš najnoviju verziju.',
  ready: 'Nova verzija je spremna. Dodirni „Osvježi” na dnu ekrana.',
  offline: 'Nema interneta, pa se ažuriranje ne može provjeriti. Planer i bez njega radi normalno.',
  failed: 'Provjera nije uspjela. Pokušaj ponovno malo kasnije.',
}

export function SettingsScreen() {
  return (
    <>
      <ScreenHeader title="Postavke" />
      <GlassCard className="flex flex-1 flex-col gap-3 p-4">
        <NameSettings />
        <LookSettings />
        <GoalSettings />
        <CategorySettings />
        <MedicationSettings />
        {isAvailable && <SyncSettings />}
        <BackupSettings />
        <AppVersion />
      </GlassCard>
    </>
  )
}

function AppVersion() {
  const [status, setStatus] = useState<UpdateResult | 'checking'>()
  return (
    <section aria-labelledby="verzija" className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-group bg-fill p-4 shadow-hairline">
      <div>
        <h2 id="verzija" className="text-[17px]">Verzija</h2>
        <p className="mt-0.5 text-[15px] text-muted select-text">{__APP_VERSION__}</p>
      </div>
      <Button
        className="px-4"
        aria-disabled={status === 'checking'}
        onClick={async () => {
          if (status === 'checking') return
          setStatus('checking')
          setStatus(await checkForUpdate())
        }}
      >
        Provjeri ažuriranje
      </Button>
      <p role="status" className="w-full text-[15px] empty:hidden">{status && MESSAGES[status]}</p>
    </section>
  )
}
