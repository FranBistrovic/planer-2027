import { useEffect, useMemo, useState } from 'react'
import type { StoredImage } from '../../data/types'
import { formatFull, toDateStr } from '../../domain/dates'
import { compareWith, keepCurrent, restoreSaved } from '../../sync/controller'
import { differences, formatWhen, loadNames, subject, type Difference, type Names } from '../../sync/describe'
import { KEEP_MS, type Conflict } from '../../sync/engine'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { imageUrl } from '../../ui/imageUrl'
import { showToast } from '../../ui/toast'
import { Actions, Notice } from './SyncKey'

type Current = Awaited<ReturnType<typeof compareWith>>

/** Sačuvana verzija uz onu koja vrijedi, jedna po jedna. */
export function SyncCompare({ conflicts, onClose }: { conflicts: Conflict[]; onClose: () => void }) {
  const [conflict] = conflicts
  const [loaded, setLoaded] = useState<{ id: string; current: Current; names: Names }>()
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    setProblem('')
    if (!conflict) return onClose()
    let ignore = false
    Promise.all([compareWith(conflict), loadNames()]).then(([current, names]) => { if (!ignore) setLoaded({ id: conflict.id, current, names }) }, console.error)
    return () => { ignore = true }
  }, [conflict?.id])

  async function act(work: () => Promise<boolean | void>, message: string) {
    if (busy) return
    setBusy(true)
    try {
      if (await work() === false) setProblem('Ova se verzija ne može vratiti, jer je ono kojemu pripada u međuvremenu obrisano.')
      else showToast(message)
    } catch (error) {
      console.error(error)
      setProblem('Nije uspjelo. Pokušaj ponovno.')
    } finally {
      setBusy(false)
    }
  }

  const ready = conflict && loaded?.id === conflict.id ? loaded : undefined
  const changes = ready && differences(conflict.table, ready.current.record, conflict.record, ready.names)
  return (
    <Dialog open title="Sačuvana verzija" onClose={onClose}>
      {ready && changes && (
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void act(() => restoreSaved(conflict.id), 'Sačuvana verzija je vraćena') }}>
          <p className="text-[15px] text-muted">
            <span className="block font-[550] text-ink">{subject(conflict, ready.names)}</span>
            Isti zapis promijenjen je na oba uređaja.{conflicts.length > 1 && ` Ovo je 1 od ${conflicts.length}.`}
          </p>
          <Version now title="Vrijedi sada" who={`${ready.current.device}, ${formatWhen(ready.current.at)}`} rows={changes} deleted={!ready.current.record} image={ready.current.image} mime={ready.current.record?.mime} />
          <Version title="Sačuvana verzija" who={`${conflict.device}, ${formatWhen(conflict.at)}`} rows={changes} image={conflict.image} mime={conflict.record.mime} />
          <p className="text-[15px] text-muted">
            {ready.current.record && 'Ako vratiš sačuvanu, sadašnja ostaje ovdje umjesto nje. '}
            Sačuvana verzija briše se sama {formatFull(toDateStr(new Date(conflict.since + KEEP_MS)))}
          </p>
          {problem && <Notice>{problem}</Notice>}
          <Actions>
            <Button className="px-4" onClick={() => void act(() => keepCurrent(conflict.id), 'Zadržana je sadašnja verzija')}>Zadrži sadašnju</Button>
            <Button variant="primary" type="submit" className="px-[18px]" aria-disabled={busy}>Vrati sačuvanu</Button>
          </Actions>
        </form>
      )}
    </Dialog>
  )
}

interface VersionProps {
  title: string
  who: string
  rows: Difference[]
  now?: boolean
  deleted?: boolean
  image?: ArrayBuffer
  mime?: unknown
}

function Version({ title, who, rows, now, deleted, image, mime }: VersionProps) {
  return (
    <section aria-label={title} className={`rounded-group p-3.5 ${now ? 'bg-active' : 'bg-fill shadow-hairline'}`}>
      <h3 className="text-[16px]">{title}</h3>
      <p className="text-[14px] text-muted">{who}</p>
      {deleted ? <p className="mt-2">Obrisano</p> : (
        <dl className="mt-2 grid gap-1.5">
          {rows.map(({ label, current, saved }) => (
            <div key={label}>
              <dt className="text-[14px] text-muted">{label}</dt>
              <dd className="wrap-anywhere whitespace-pre-line">{(now ? current : saved) ?? 'nije upisano'}</dd>
            </div>
          ))}
        </dl>
      )}
      {image && <Picture data={image} mime={mime as string} alt={title} />}
    </section>
  )
}

function Picture({ data, mime, alt }: StoredImage & { alt: string }) {
  const url = useMemo(() => imageUrl({ data, mime }), [data, mime])
  useEffect(() => () => URL.revokeObjectURL(url), [url])
  return <img src={url} alt={alt} className="mt-2 max-h-48 rounded-button" />
}
