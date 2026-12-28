import { useRef, useState, type ReactNode } from 'react'
import { countRecords, createBackup, importBackup, markBackedUp, restoreBeforeImport } from '../../data/backup'
import { parseBackup, type Backup } from '../../data/backupFormat'
import { useSettings } from '../../data/settings'
import type { Timestamp } from '../../data/types'
import { formatMoment, toDateStr } from '../../domain/dates'
import { formatNumber } from '../../domain/numbers'
import { BACKUP_DAYS, isBackupDue } from '../../domain/reminder'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { DialogActions } from '../../ui/DialogActions'
import { saveFile } from '../../ui/saveFile'
import { clearUndo } from '../../ui/toast'
import { useToday } from '../../ui/useToday'

const UNCHANGED = 'Tvoji podaci nisu promijenjeni.'
const PROBLEMS = {
  invalid: `Datoteka nije kopija planera ili je oštećena. ${UNCHANGED}`,
  newer: `Kopija je iz novije verzije planera. Prvo ažuriraj planer. ${UNCHANGED}`,
}

/** Pripremljena datoteka vrijedi kratko, da se kasnije ne spremi zastarjela kopija. */
const PREPARED_MS = 60_000

interface Prepared {
  file: File
  exportedAt: Timestamp
}

async function prepare(): Promise<Prepared> {
  const { json, exportedAt } = await createBackup()
  const now = new Date(exportedAt)
  const time = now.toTimeString().slice(0, 5).replace(':', '-')
  const file = new File([json], `planer-2027-kopija-${toDateStr(now)}-${time}.json`, { type: 'application/json' })
  return { file, exportedAt }
}

export function BackupSettings() {
  const settings = useSettings()
  const today = useToday()
  const [status, setStatus] = useState('')
  const [pending, setPending] = useState<Backup | 'before'>()
  // Sprječava da drugi dodir pokrene isti posao još jednom.
  const busy = useRef(false)
  const prepared = useRef<Prepared>(undefined)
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

  const save = () => run(async () => {
    const waiting = prepared.current
    const ready = waiting && Date.now() - waiting.exportedAt < PREPARED_MS ? waiting : await prepare()
    prepared.current = undefined
    const result = await saveFile(ready.file)
    if (result === 'cancelled') return 'Spremanje je prekinuto, kopija nije napravljena.'
    if (result === 'blocked') {
      // Sljedeći dodir dijeli odmah, bez čekanja baze.
      prepared.current = ready
      return 'Kopija je spremna. Još jednom dodirni „Spremi kopiju”.'
    }
    await markBackedUp(ready.exportedAt)
    return 'Kopija je spremljena.'
  }, 'Kopija nije napravljena. Pokušaj ponovno.')

  const choose = (file: File) => run(async () => {
    const parsed = parseBackup(await file.text())
    if (!parsed.ok) return PROBLEMS[parsed.reason]
    setPending(parsed.backup)
    return ''
  }, PROBLEMS.invalid)

  const confirm = () => run(async () => {
    const source = pending!
    setPending(undefined)
    await (source === 'before' ? restoreBeforeImport() : importBackup(source))
    prepared.current = undefined
    clearUndo()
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
        onClose={() => setPending(undefined)}
      >
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void confirm() }}>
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
          <DialogActions submit="Zamijeni podatke" onCancel={() => setPending(undefined)} />
        </form>
      </Dialog>
    </section>
  )
}

function Facts({ rows }: { rows: [label: string, value: ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-muted">{label}</dt>
          <dd className="font-medium">{value}</dd>
        </div>
      ))}
    </dl>
  )
}
