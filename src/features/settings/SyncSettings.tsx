import { useState, type ReactNode } from 'react'
import { formatNumber, countOf } from '../../domain/numbers'
import { confirmDeletions, disableSync, restoreMissing, setComparing, showKey, useSync, type SyncState } from '../../sync/controller'
import { conflictMessage, formatWhen } from '../../sync/describe'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { Icon, type IconName } from '../../ui/icons'
import { saved, showToast } from '../../ui/toast'
import { checkForUpdate } from '../../ui/updates'
import { SyncCompare } from './SyncCompare'
import { Actions, SyncKey } from './SyncKey'
import { SyncSetup, SyncSignIn } from './SyncSetup'

const changes = (n: number) => countOf(n, 'promjena čeka', 'promjene čekaju', 'promjena čeka')
const KEPT = 'Spremljene su na ovom uređaju. Poslat će se same kad se internet vrati.'

/** Jedno stanje, ono koje je u tom trenutku najvažnije. */
function statusOf({ failed, blocked, missing, connection, clockOff, pending, lastSyncAt }: SyncState): [icon: IconName, title: string, text: string] {
  if (failed) return ['close', 'Sinkronizacija se nije pokrenula', 'Planer radi normalno i svi su podaci ovdje. Zatvori planer i ponovno ga otvori.']
  if (blocked === 'key') return ['close', 'Ključ je promijenjen na drugom uređaju', 'Isključi sinkronizaciju pa je ponovno uključi s novim ključem. Podaci na ovom uređaju ostaju.']
  if (blocked === 'update') return ['undo', 'Drugi uređaj ima noviju verziju planera', 'Sinkronizacija čeka da ažuriraš i ovaj. Planer dotad radi normalno.']
  if (blocked === 'deletions') {
    return ['trash', `Na ovom uređaju ${countOf(missing, 'nedostaje', 'nedostaju', 'nedostaje').split(' ')[1]} ${countOf(missing, 'zapis', 'zapisa', 'zapisa')}`, 'Na drugom uređaju još postoje. Ništa nije poslano dok ne odabereš.']
  }
  if (connection === 'license') return ['close', 'Račun za sinkronizaciju nije aktivan', 'Promjene se zasad ne prenose. Svi su podaci na ovom uređaju, a planer radi normalno.']
  if (connection === 'signin') return ['clock', 'Treba se ponovno prijaviti', 'Prijava je istekla. Podaci su sačuvani i poslat će se nakon prijave.']
  if (clockOff) return ['clock', 'Sat na ovom uređaju možda nije točan', 'Provjeri u Postavkama uređaja: Općenito, Datum i vrijeme, Automatski. Podaci su sačuvani.']
  if (connection === 'offline') return ['clock', pending ? `${changes(pending)} internet` : 'Nema interneta', pending ? KEPT : 'Planer radi normalno, a promjene će se poslati kad se internet vrati.']
  if (connection === 'error') return ['clock', 'Poslužitelj se ne javlja', 'Promjene su spremljene na ovom uređaju. Pokušaj se ponavlja sam.']
  if (connection === 'sending' || !lastSyncAt) return ['clock', 'Usklađujem…', pending ? `${changes(pending)} slanje.` : 'Planer možeš koristiti normalno.']
  return ['check', 'Sve je usklađeno', `Zadnji put ${formatWhen(lastSyncAt)}`]
}

type Open = 'setup' | 'signin' | 'key' | 'disable'

export function SyncSettings() {
  const sync = useSync()
  const [open, setOpen] = useState<Open>()
  const [code, setCode] = useState('')
  const [message, setMessage] = useState('')
  const [updating, setUpdating] = useState(false)
  const close = () => setOpen(undefined)

  const openKey = () => { void saved(showKey().then((key) => { setCode(key); setOpen('key') })) }
  const disable = async () => {
    close()
    await saved(disableSync())
    setMessage('Sinkronizacija je isključena. Svi podaci ostali su na ovom uređaju.')
  }

  const [icon, title, text] = statusOf(sync)
  const { conflicts } = sync
  return (
    <section aria-labelledby="postavke-sinkronizacija" className="rounded-group bg-fill p-4 shadow-hairline">
      <h2 id="postavke-sinkronizacija" className="text-[17px]">Sinkronizacija</h2>
      {!sync.on ? (
        <>
          <p className="mt-0.5 text-[15px] text-muted">Isključena. Podaci su samo na ovom uređaju.</p>
          <Row><Button className="px-4" onClick={() => { setMessage(''); setOpen('setup') }}>Uključi sinkronizaciju</Button></Row>
          <p role="status" className="mt-3 text-[15px] empty:hidden">{message}</p>
        </>
      ) : (
        <>
          <div role="status" className="mt-2 flex items-start gap-3">
            <span className="grid size-10 flex-none place-items-center rounded-button bg-active text-accent"><Icon name={icon} /></span>
            <div className="min-w-0"><p className="font-[550]">{title}</p><p className="text-[15px] text-muted">{text}</p></div>
          </div>
          {sync.blocked === 'update' && (
            <Row>
              <Button className="px-4" aria-disabled={updating} onClick={async () => {
                if (updating) return
                setUpdating(true)
                const result = await checkForUpdate()
                setUpdating(false)
                showToast(result === 'ready' ? 'Dodirni „Osvježi” na dnu ekrana' : 'Nova verzija još nije preuzeta. Pokušaj malo kasnije.')
              }}>
                Provjeri ažuriranje
              </Button>
            </Row>
          )}
          {sync.blocked === 'deletions' && (
            <Row>
              <Button variant="primary" className="px-4" onClick={() => void saved(restoreMissing())}>Vrati ih na ovaj uređaj</Button>
              <Button className="px-4" onClick={confirmDeletions}>Obriši ih i na drugom</Button>
            </Row>
          )}
          {!sync.blocked && sync.connection === 'signin' && sync.email && <Row><Button variant="primary" className="px-4" onClick={() => setOpen('signin')}>Prijavi se</Button></Row>}
          {conflicts.length > 0 && (
            <button type="button" onClick={() => setComparing(true)} className="mt-3 flex min-h-[56px] w-full items-center gap-3 rounded-button bg-active px-3.5 py-2 text-left">
              <Icon name="paste" className="size-[22px] flex-none text-accent" />
              <span className="min-w-0 flex-1">
                <span className="block font-[550]">Sačuvane verzije: {formatNumber(conflicts.length)}</span>
                <span className="block text-[14px] text-muted">{conflictMessage(conflicts)}</span>
              </span>
              <Icon name="right" className="size-[18px] flex-none text-accent" />
            </button>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-hair pt-3">
            <p className="w-full text-[15px] wrap-anywhere text-muted select-text empty:hidden min-[641px]:mr-auto min-[641px]:w-auto">{sync.email}</p>
            {!sync.failed && <Button className="px-4" onClick={openKey}>Prikaži ključ</Button>}
            <Button className="px-4" onClick={() => setOpen('disable')}>Isključi</Button>
          </div>
        </>
      )}

      {open === 'setup' && <SyncSetup onClose={close} />}
      {open === 'signin' && <SyncSignIn onClose={close} />}
      <Dialog open={open === 'key'} title="Ključ" idle onClose={close}>
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); close() }}>
          <p>Na drugom uređaju otvori Postavke, Sinkronizacija, pa skeniraj ili upiši ovaj ključ.</p>
          <SyncKey code={code} />
          <Actions><Button variant="primary" type="submit" className="px-[18px]">Gotovo</Button></Actions>
        </form>
      </Dialog>
      <Dialog open={open === 'disable'} title="Isključi sinkronizaciju" idle onClose={close}>
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void disable() }}>
          <p><b className="font-semibold">Svi podaci ostaju na ovom uređaju.</b> Ništa se ne briše ni na drugom.</p>
          {sync.pending > 0 && <p>{changes(sync.pending)} slanje i neće stići na drugi uređaj.</p>}
          {conflicts.length > 0 && <p>Sačuvane verzije ({formatNumber(conflicts.length)}) više neće biti dostupne na ovom uređaju.</p>}
          <p className="text-[15px] text-muted">Nove promjene više se neće prenositi. Ključ se uklanja s ovog uređaja, a za ponovno uključivanje opet će ti trebati.</p>
          {!sync.failed && <div><Button className="px-4" onClick={openKey}>Prikaži ključ</Button></div>}
          <Actions>
            <Button variant="plain" className="px-3" onClick={close}>Odustani</Button>
            <Button variant="primary" type="submit" className="px-[18px]">Isključi</Button>
          </Actions>
        </form>
      </Dialog>
      {sync.comparing && conflicts.length > 0 && <SyncCompare conflicts={conflicts} onClose={() => setComparing(false)} />}
    </section>
  )
}

const Row = ({ children }: { children: ReactNode }) => <div className="mt-3 flex flex-wrap gap-2">{children}</div>
