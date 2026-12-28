import { useRef, useState } from 'react'
import { countRecords, importBackup, restoreBeforeImport } from '../../data/backup'
import { parseBackup, type Backup } from '../../data/backupFormat'
import { useSettings } from '../../data/settings'
import { formatMoment } from '../../domain/dates'
import { formatNumber } from '../../domain/numbers'
import { BACKUP_DAYS, isBackupDue } from '../../domain/reminder'
import { confirmDeletions, disableSync, useSync } from '../../sync/controller'
import { Button } from '../../ui/Button'
import { Choices } from '../../ui/Choices'
import { Dialog } from '../../ui/Dialog'
import { DialogActions } from '../../ui/DialogActions'
import { Facts } from '../../ui/Facts'
import { forgetPrepared, saveBackup } from '../../ui/saveBackup'
import { clearUndo } from '../../ui/toast'
import { useToday } from '../../ui/useToday'

const UNCHANGED = 'Tvoji podaci nisu promijenjeni.'
const PROBLEMS = {
  invalid: `Datoteka nije kopija planera ili je oštećena. ${UNCHANGED}`,
  newer: `Kopija je iz novije verzije planera. Prvo ažuriraj planer. ${UNCHANGED}`,
}

const SAVED = {
  saved: 'Kopija je spremljena.',
  cancelled: 'Spremanje je prekinuto, kopija nije napravljena.',
  // Sljedeći dodir dijeli odmah, bez čekanja baze.
  blocked: 'Kopija je spremna. Još jednom dodirni „Spremi kopiju”.',
}

export function BackupSettings() {
  const settings = useSettings()
  const today = useToday()
  const [status, setStatus] = useState('')
  const sync = useSync()
  const [everywhere, setEverywhere] = useState<'both' | 'here'>()
  const [pending, setPending] = useState<Backup | 'before'>()
  // Sprječava da drugi dodir pokrene isti posao još jednom.
  const busy = useRef(false)
  const picker = useRef<HTMLInputElement>(null)
  if (!settings) return null
  const { lastBackupAt, beforeImportAt } = settings

  async function run(action: () => Promise<string>, failure: string) {
    if (busy.current) return
    busy.current = true
    setStatus('')
    try {
      setStatus(await action())
    } catch (error) {
      console.error(error)
      setStatus(failure)
    } finally {
      busy.current = false
    }
  }

  const save = () => run(async () => SAVED[await saveBackup()], 'Kopija nije napravljena. Pokušaj ponovno.')

  const choose = (file: File) => run(async () => {
    const parsed = parseBackup(await file.text())
    if (!parsed.ok) return PROBLEMS[parsed.reason]
    setPending(parsed.backup)
    return ''
  }, PROBLEMS.invalid)

  const close = () => { setPending(undefined); setEverywhere(undefined) }

  const confirm = () => run(async () => {
    const source = pending!
    close()
    // Isključivanje ide prvo, da se uvezeno ni na trenutak ne pošalje.
    if (sync.on && everywhere === 'here') await disableSync()
    await (source === 'before' ? restoreBeforeImport() : importBackup(source))
    forgetPrepared()
    clearUndo()
    // Uvoz namjerno briše sve čega u kopiji nema, pa ne treba još jednu potvrdu.
    if (sync.on && everywhere === 'both') confirmDeletions()
    return source === 'before' ? 'Vraćeno je stanje prije uvoza.' : 'Podaci su vraćeni iz kopije.'
  }, `Vraćanje nije uspjelo. ${UNCHANGED}`)

  return (
    <section aria-labelledby="postavke-kopija" className="rounded-group bg-fill p-4 shadow-hairline">
      <h2 id="postavke-kopija" className="text-[17px]">Sigurnosna kopija</h2>
      <p className="mt-0.5 text-[15px] text-muted">
        {lastBackupAt ? `Zadnja kopija: ${formatMoment(lastBackupAt)}` : 'Još nema nijedne kopije.'}
      </p>
      {isBackupDue(today, settings) && <p className="mt-1.5 text-[15px]">Prošlo je {BACKUP_DAYS} ili više dana, pa je vrijeme za sigurnosnu kopiju.</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button className="px-4" onClick={() => void save()}>Spremi kopiju</Button>
        <Button className="px-4" onClick={() => picker.current!.click()}>Vrati iz kopije</Button>
        <input
          ref={picker}
          type="file"
          accept="application/json,.json"
          aria-label="Datoteka s kopijom"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0]
            // Ista datoteka mora se moći odabrati i drugi put.
            if (file) void choose(file).finally(() => { if (picker.current) picker.current.value = '' })
          }}
        />
      </div>
      <p role="status" className="mt-3 text-[15px] empty:hidden">{status}</p>
      <p className="mt-3 text-[15px] text-muted">
        Datoteka nije šifrirana i sadrži osobne podatke, zato je čuvaj na sigurnom mjestu.
        {sync.on && ' Sinkronizacija ne zamjenjuje kopiju: što se obriše na jednom uređaju, briše se i na drugom.'}
      </p>
      {beforeImportAt && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-hair pt-3">
          <p className="text-[15px] text-muted">Stanje prije uvoza: {formatMoment(beforeImportAt)}</p>
          <Button className="px-4" onClick={() => setPending('before')}>Vrati stanje prije uvoza</Button>
        </div>
      )}

      <Dialog
        open={!!pending}
        title={pending === 'before' ? 'Vrati stanje prije uvoza' : 'Vrati iz kopije'}
        onClose={close}
      >
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); if (!sync.on || everywhere) void confirm() }}>
          {pending === 'before' ? (
            <>
              <Facts rows={[['Stanje od', formatMoment(beforeImportAt!)]]} />
              <p>Sve što je uneseno nakon tog uvoza bit će izgubljeno.</p>
            </>
          ) : pending && (
            <>
              <Facts rows={[['Kopija od', formatMoment(pending.exportedAt)], ['Broj zapisa', formatNumber(countRecords(pending.data))]]} />
              <p>Kopija zamjenjuje sve podatke koji su sada u planeru.</p>
              <p className="text-[15px] text-muted">
                Sadašnje stanje ostaje spremljeno na ovom uređaju i može se vratiti u Postavkama.
                {beforeImportAt && ` Ranije spremljeno stanje od ${formatMoment(beforeImportAt)} pritom se briše.`}
              </p>
            </>
          )}
          {sync.on && (
            <Choices
              legend="Sinkronizacija je uključena. Gdje zamijeniti podatke?"
              name="uvoz-gdje"
              choices={[{ value: 'both', content: 'Na oba uređaja' }, { value: 'here', content: 'Samo na ovom' }]}
              value={everywhere}
              onChange={setEverywhere}
            >
              <p className="w-full text-[15px] text-muted empty:hidden">
                {everywhere === 'here' && 'Sinkronizacija će se na ovom uređaju isključiti.'}
                {everywhere === 'both' && 'Podaci će se zamijeniti i na drugom uređaju.'}
              </p>
            </Choices>
          )}
          <DialogActions submit="Zamijeni podatke" onCancel={close} />
        </form>
      </Dialog>
    </section>
  )
}
