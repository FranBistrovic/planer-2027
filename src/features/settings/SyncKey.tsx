import { useState, type ReactNode } from 'react'
import { renderSVG } from 'uqr'
import { Button } from '../../ui/Button'
import { Icon, type IconName } from '../../ui/icons'
import { saveFile } from '../../ui/saveFile'

/** Zajednički dijelovi dijaloga sinkronizacije. */

export const Actions = ({ children }: { children: ReactNode }) => <div className="dialog-actions mt-1 flex flex-wrap justify-end gap-2">{children}</div>

export const IconButton = ({ icon, onClick, children }: { icon: IconName; onClick: () => void; children: ReactNode }) => (
  <Button className="grid-flow-col gap-[7px] pr-4 pl-3" onClick={onClick}><Icon name={icon} className="size-[18px] text-accent" />{children}</Button>
)

export const Notice = ({ icon = 'close', children }: { icon?: IconName; children: ReactNode }) => (
  <div role={icon === 'close' ? 'alert' : undefined} className="flex gap-2.5 rounded-button bg-active px-3.5 py-3 text-[15px]">
    <Icon name={icon} className="mt-px size-[18px] flex-none text-accent" /><p>{children}</p>
  </div>
)

export function Progress({ label, done, all }: { label: string; done: number; all: number }) {
  const percent = all ? Math.round((done / all) * 100) : 0
  return (
    <div className="sync-bar" role="progressbar" aria-label={label} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
      <i style={{ width: `${percent}%` }} />
    </div>
  )
}

/** Ključ kao QR kod i tekst, s načinima da se spremi izvan planera. */
export function SyncKey({ code }: { code: string }) {
  const [status, setStatus] = useState('')
  const act = (work: () => Promise<string>) => { work().then(setStatus, () => setStatus('Nije uspjelo. Ključ možeš prepisati.')) }
  return (
    <>
      <div className="sync-qr" role="img" aria-label="QR kod ključa" dangerouslySetInnerHTML={{ __html: renderSVG(code, { border: 0, blackColor: 'currentColor', whiteColor: 'none' }) }} />
      <p className="sync-key select-text" aria-label="Ključ">{code.split('-').map((group, i) => <span key={i}>{group}</span>)}</p>
      <div className="flex flex-wrap justify-center gap-2">
        <IconButton icon="paste" onClick={() => act(async () => { await navigator.clipboard.writeText(code); return 'Ključ je kopiran.' })}>Kopiraj</IconButton>
        <IconButton
          icon="external"
          onClick={() => act(async () => (await saveFile(new File([`Ključ za sinkronizaciju planera\n\n${code}\n`], 'planer-2027-kljuc.txt', { type: 'text/plain' }))) === 'saved' ? 'Ključ je spremljen.' : 'Ključ nije spremljen.')}
        >
          Spremi u Datoteke
        </IconButton>
      </div>
      <p role="status" className="text-center text-[15px] empty:hidden">{status}</p>
    </>
  )
}
