import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  cancelSetup, countLocal, createKey, download, enableFirst, isPlannerEmpty, signIn, signInAgain, unlock, useSync, wipeCloud,
} from '../../sync/controller'
import { keyToCode } from '../../sync/crypto'
import type { AskCode } from '../../sync/session'
import { formatNumber } from '../../domain/numbers'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { Facts } from '../../ui/Facts'
import { Field, inputClass } from '../../ui/Field'
import { Icon, type IconName } from '../../ui/icons'
import { readQr } from '../../ui/readQr'
import { saveBackup } from '../../ui/saveBackup'
import { Actions, IconButton, Notice, Progress, SyncKey } from './SyncKey'

type Step = 'intro' | 'email' | 'code' | 'key' | 'check' | 'sending' | 'enter' | 'lost' | 'full' | 'download'
type Key = Uint8Array<ArrayBuffer>

const TITLES: Record<Step, string> = {
  intro: 'Uključi sinkronizaciju', email: 'Prijava', code: 'Upiši kod iz e-maila', key: 'Spremi ključ', check: 'Provjeri ključ',
  sending: 'Šaljem planer', enter: 'Upiši ključ', lost: 'Nemam ključ', full: 'Ovaj uređaj već ima podatke', download: 'Preuzimam planer',
}
const PROBLEMS = {
  copy: 'Kopija nije spremljena, pa se dalje ne ide. Pokušaj ponovno.',
  blocked: 'Kopija je spremna. Još jednom dodirni gumb da je spremiš.',
  signIn: 'Prijava nije uspjela. Provjeri e-mail i internet, pa pokušaj ponovno.',
  last4: 'Znakovi se ne podudaraju s ključem. Provjeri što je spremljeno.',
  enable: 'Uključivanje nije uspjelo. Provjeri internet i pokušaj ponovno. Tvoji podaci nisu promijenjeni.',
  typo: 'U ključu je pogreška u prepisivanju. Provjeri znakove i pokušaj ponovno.',
  wrong: 'Ovaj ključ ne otvara tvoje podatke. Možda je od neke ranije sinkronizacije. Ništa nije promijenjeno ni poslano.',
  open: 'Podaci iz oblaka ne mogu se otvoriti. Provjeri internet i imaju li oba uređaja najnoviju verziju planera.',
  qr: 'Na slici nema čitljivog QR koda. Slikaj ga izbliza ili prepiši ključ.',
  paste: 'Lijepljenje nije dopušteno. Dodirni polje i zalijepi ondje.',
  download: 'Preuzimanje nije uspjelo. Provjeri internet i pokušaj ponovno.',
  wipe: 'Brisanje nije dovršeno. Provjeri internet i pokušaj ponovno.',
}

const Point = ({ icon, children }: { icon: IconName; children: ReactNode }) => (
  <li className="flex gap-3"><Icon name={icon} className="mt-px size-5 flex-none text-accent" /><span>{children}</span></li>
)
const Muted = ({ children }: { children: ReactNode }) => <p className="text-[15px] text-muted">{children}</p>
/** Isti zamjenjivi znakovi kao kod upisa cijelog ključa. */
const plain = (text: string) => text.toUpperCase().replace(/[^0-9A-Z]/g, '').replaceAll('O', '0').replace(/[IL]/g, '1')

/** Čeka upis koda iz e-maila. Odustajanje prekida prijavu. */
function useCode(onAsk: (wrong: boolean) => void) {
  const waiting = useRef<{ resolve: (code: string) => void; reject: (reason: Error) => void }>(undefined)
  const ask: AskCode = (wrong) => new Promise((resolve, reject) => {
    waiting.current = { resolve, reject }
    onAsk(wrong)
  })
  const answer = (code: string) => { waiting.current?.resolve(code); waiting.current = undefined }
  const cancel = () => { waiting.current?.reject(new Error('Odustajanje')); waiting.current = undefined }
  return { ask, answer, cancel }
}

export function SyncSetup({ onClose }: { onClose: () => void }) {
  const sync = useSync()
  const [step, setStep] = useState<Step>('intro')
  const [email, setEmail] = useState('')
  const [entered, setEntered] = useState('')
  const [problem, setProblem] = useState<keyof typeof PROBLEMS | 'code'>()
  const [busy, setBusy] = useState(false)
  const [key, setKey] = useState<{ key: Key; code: string }>()
  const [counts, setCounts] = useState({ here: 0, cloud: 0 })
  const [loaded, setLoaded] = useState([0, 0])
  const [confirming, setConfirming] = useState(false)
  const photo = useRef<HTMLInputElement>(null)
  const abort = useRef(new AbortController())
  const closed = useRef(false)
  /** Zašto je prijava prekinuta: novi kod ili drugi e-mail. */
  const interrupted = useRef<'resend' | 'email'>(undefined)
  const code = useCode((wrong) => {
    setBusy(false)
    setEntered('')
    setProblem(wrong ? 'code' : undefined)
    setStep('code')
  })

  const go = (next: Step) => { setEntered(''); setProblem(undefined); setConfirming(false); setStep(next) }

  /** Jedan posao odjednom; neuspjeh ostaje vidljiv na istom koraku. */
  async function run(work: () => Promise<void>, failure: keyof typeof PROBLEMS) {
    if (busy) return
    setBusy(true)
    setProblem(undefined)
    try {
      await work()
    } catch (error) {
      if (closed.current) return
      console.error(error)
      setProblem(failure)
    } finally {
      setBusy(false)
    }
  }

  /** Uključivanje je dovršeno. */
  function finish() {
    closed.current = true
    onClose()
  }

  function close() {
    if (closed.current) return
    finish()
    if (sync.on) return
    // Preuzimanje se prekida samo ako planer još nije zamijenjen; tada `take` sam čisti za sobom.
    if (step === 'download') return abort.current.abort()
    code.cancel()
    cancelSetup().catch(console.error)
  }

  const begin = () => run(async () => {
    const result = await saveBackup()
    if (result === 'saved') go('email')
    else setProblem(result === 'blocked' ? 'blocked' : 'copy')
  }, 'copy')

  async function login() {
    setBusy(true)
    setProblem(undefined)
    interrupted.current = undefined
    try {
      const found = await signIn(email.trim(), code.ask)
      if (closed.current) return
      if (found === 'existing') go('enter')
      else await makeKey()
    } catch (error) {
      if (closed.current) return
      // TypeScript ne vidi da se vrijednost mijenja dok prijava čeka.
      const reason = interrupted.current as 'resend' | 'email' | undefined
      setStep('email')
      // Upis je moguć tek kad je novi kod stvarno zatražen.
      if (reason === 'resend') return void login()
      if (!reason) {
        console.error(error)
        setProblem('signIn')
      }
    }
    setBusy(false)
  }

  async function makeKey() {
    const fresh = createKey()
    setKey({ key: fresh, code: await keyToCode(fresh) })
    go('key')
  }

  const enable = () => {
    if (plain(entered) !== key!.code.slice(-4)) return setProblem('last4')
    void run(async () => go(await enableFirst(key!.key) === 'started' ? 'sending' : 'enter'), 'enable')
  }

  const enter = (typed: string) => run(async () => {
    const result = await unlock(typed)
    if (!result.ok) return setProblem(result.reason)
    setKey({ key: result.key, code: typed })
    if (await isPlannerEmpty()) return take(result.key)
    setCounts({ here: await countLocal(), cloud: result.records })
    go('full')
  }, 'open')

  async function take(from: Key) {
    abort.current = new AbortController()
    setLoaded([0, 0])
    go('download')
    try {
      await download(from, (done, all) => { if (done % 20 === 0 || done === all) setLoaded([done, all]) }, abort.current.signal)
      finish()
    } catch (error) {
      if (closed.current) return void cancelSetup().catch(console.error)
      console.error(error)
      setStep('enter')
      setProblem('download')
    }
  }

  const wipe = () => {
    if (!confirming) return setConfirming(true)
    void run(async () => { await wipeCloud(); await makeKey() }, 'wipe')
  }

  const sent = step === 'sending' && !!sync.lastSyncAt && !sync.pending
  useEffect(() => { if (sent) finish() }, [sent])

  const submit: Partial<Record<Step, () => void>> = {
    intro: begin, email: login, key: () => go('check'), check: enable, sending: close, lost: wipe,
    code: () => { setBusy(true); code.answer(entered.trim()) },
    enter: () => void enter(entered), full: () => void run(() => take(key!.key), 'download'),
  }
  const cancelButton = <Button variant="plain" className="px-3" onClick={close}>Odustani</Button>
  const next = (label: string) => <Button variant="primary" type="submit" className="px-[18px]" aria-disabled={busy}>{label}</Button>
  const error = problem && problem !== 'code' && <Notice>{PROBLEMS[problem]}</Notice>

  return (
    <Dialog open title={TITLES[step]} idle={step === 'sending'} onClose={close}>
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); if (!busy) submit[step]?.() }}>
        {step === 'intro' && <>
          <p>Planer će biti isti na iPadu i iPhoneu.</p>
          <ul className="grid gap-3">
            <Point icon="paste">Prvo se na ovom uređaju spremi kopija planera.</Point>
            <Point icon="check">Sve se šifrira na uređaju prije slanja. Ključ imaš samo ti.</Point>
            <Point icon="external">Poslužitelj je u SAD-u. Vidi tvoj e-mail i kada se planer usklađuje, ali ne i što u njemu piše.</Point>
          </ul>
          {error}
          <Actions>{cancelButton}{next('Spremi kopiju i nastavi')}</Actions>
        </>}

        {step === 'email' && <>
          <Field label="E-mail">{(id) => <input id={id} type="email" required autoComplete="email" className={inputClass} value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
          <Muted>Stići će kod za prijavu. Lozinka ne postoji. Na oba uređaja koristi isti e-mail.</Muted>
          {error}
          <Actions>{cancelButton}{next(busy ? 'Šaljem…' : 'Pošalji kod')}</Actions>
        </>}

        {step === 'code' && <>
          <CodeFields email={email} value={entered} onChange={setEntered} wrong={problem === 'code'} />
          <div className="flex flex-wrap gap-2">
            <Button className="px-4" onClick={() => { interrupted.current = 'resend'; code.cancel() }}>Pošalji novi kod</Button>
            <Button className="px-4" onClick={() => { interrupted.current = 'email'; code.cancel() }}>Promijeni e-mail</Button>
          </div>
          <Actions>{cancelButton}{next(busy ? 'Prijavljujem…' : 'Prijavi se')}</Actions>
        </>}

        {step === 'key' && <>
          <p>Ovaj ključ otvara tvoje podatke na drugom uređaju. Spremi ga izvan planera, na primjer u Lozinke ili na papir.</p>
          <SyncKey code={key!.code} />
          <Notice icon="paste">Ako izgubiš ključ i oba uređaja, podatke iz oblaka ne može otvoriti nitko.</Notice>
          <Actions>{cancelButton}{next('Ključ je spremljen')}</Actions>
        </>}

        {step === 'check' && <>
          <Field label="Zadnja 4 znaka spremljenog ključa">{(id) => <KeyInput id={id} maxLength={4} placeholder="4 znaka" value={entered} onChange={setEntered} />}</Field>
          <Muted>Tako znamo da je ključ stvarno zapisan prije nego što se išta pošalje.</Muted>
          {error}
          <Actions><Button variant="plain" className="px-3" onClick={() => go('key')}>Natrag na ključ</Button>{next('Uključi')}</Actions>
        </>}

        {step === 'sending' && <>
          <Progress label="Slanje" done={sync.total - sync.pending} all={sync.total} />
          <Muted>{formatNumber(sync.total - sync.pending)} od {formatNumber(sync.total)} zapisa. Ako se prekine, kasnije se nastavlja samo.</Muted>
          <Actions>{next('Nastavi u pozadini')}</Actions>
        </>}

        {step === 'enter' && <>
          <p>U oblaku već postoji tvoj planer. Ključ je na prvom uređaju: Postavke, Sinkronizacija, Prikaži ključ.</p>
          <div className="flex flex-wrap gap-2">
            <IconButton icon="photo" onClick={() => photo.current!.click()}>Slikaj QR kod</IconButton>
            <IconButton icon="paste" onClick={() => { navigator.clipboard.readText().then((text) => { setEntered(text); setProblem(undefined) }, () => setProblem('paste')) }}>Zalijepi</IconButton>
          </div>
          <input
            ref={photo}
            type="file"
            accept="image/*"
            capture="environment"
            aria-label="Fotografija QR koda"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) void run(async () => {
                const found = await readQr(file)
                if (found) setEntered(found)
                else setProblem('qr')
              }, 'qr')
            }}
          />
          <Field label="Ili prepiši ključ">
            {(id) => (
              <textarea
                id={id} rows={3} autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} placeholder="14 skupina po 4 znaka"
                className={`${inputClass} resize-none tracking-[.04em]`} value={entered} onChange={(e) => setEntered(e.target.value)}
              />
            )}
          </Field>
          {error}
          <div><Button className="px-4" onClick={() => { void countLocal().then((here) => { setCounts({ here, cloud: 0 }); go('lost') }) }}>Nemam ključ</Button></div>
          <Actions>{cancelButton}{next(busy ? 'Provjeravam…' : 'Preuzmi planer')}</Actions>
        </>}

        {step === 'lost' && <>
          <p>Bez ključa podatke iz oblaka ne može otvoriti nitko. Ako je planer na ovom uređaju potpun, možeš krenuti ispočetka s njim i novim ključem.</p>
          <Facts rows={[['Na ovom uređaju', `${formatNumber(counts.here)} zapisa`]]} />
          <Notice icon="trash">Sve što je sada u oblaku trajno se briše. Podaci na uređajima ostaju, a drugi uređaj tražit će novi ključ.</Notice>
          {error}
          <Actions><Button variant="plain" className="px-3" onClick={() => go('enter')}>Natrag</Button>{next(busy ? 'Brišem…' : confirming ? 'Potvrdi brisanje' : 'Obriši iz oblaka')}</Actions>
        </>}

        {step === 'full' && <>
          <Facts rows={[['Na ovom uređaju', `${formatNumber(counts.here)} zapisa`], ['U oblaku', `${formatNumber(counts.cloud)} zapisa`]]} />
          <p>Podaci iz oblaka zamijenit će podatke na ovom uređaju. Dva se planera ne spajaju.</p>
          <Muted>Sadašnje stanje prvo se sprema i može se vratiti u Postavkama.</Muted>
          {error}
          <Actions>{cancelButton}{next('Spremi i zamijeni')}</Actions>
        </>}

        {step === 'download' && <>
          <Progress label="Preuzimanje" done={loaded[0]} all={loaded[1]} />
          <Muted>{formatNumber(loaded[0])} od {formatNumber(loaded[1])} zapisa. Podaci na ovom uređaju mijenjaju se tek kad stigne sve.</Muted>
          <Actions>{cancelButton}</Actions>
        </>}
      </form>
    </Dialog>
  )
}

const KeyInput = ({ onChange, ...props }: { id: string; maxLength: number; placeholder: string; value: string; onChange: (value: string) => void }) => (
  <input {...props} autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} className={inputClass} onChange={(e) => onChange(e.target.value)} />
)

const CodeFields = ({ email, value, onChange, wrong }: { email: string; value: string; onChange: (value: string) => void; wrong: boolean }) => (
  <>
    <p>Kod je poslan na <b className="font-semibold">{email}</b>.</p>
    <Field label="Kod">{(id) => <input id={id} required autoComplete="one-time-code" autoCapitalize="none" autoCorrect="off" spellCheck={false} className={inputClass} placeholder="Kod iz e-maila" value={value} onChange={(e) => onChange(e.target.value)} />}</Field>
    {wrong && <Notice>Kod nije ispravan ili je istekao. Pokušaj ponovno ili zatraži novi.</Notice>}
  </>
)

/** Prijava je istekla; ključ i podaci ostaju, treba samo novi kod. */
export function SyncSignIn({ onClose }: { onClose: () => void }) {
  const { email = '' } = useSync()
  const [entered, setEntered] = useState('')
  const [state, setState] = useState<'idle' | 'busy' | 'asking' | 'wrong' | 'failed'>('idle')
  const code = useCode((wrong) => { setEntered(''); setState(wrong ? 'wrong' : 'asking') })
  const closed = useRef(false)
  const close = () => { closed.current = true; code.cancel(); onClose() }
  const start = () => {
    setState('busy')
    signInAgain(code.ask).then(close, (error) => {
      if (closed.current) return
      console.error(error)
      setState('failed')
    })
  }
  return (
    <Dialog open title="Prijavi se ponovno" idle onClose={close}>
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); if (state === 'asking' || state === 'wrong') { setState('busy'); code.answer(entered.trim()) } else if (state !== 'busy') start() }}>
        {state === 'asking' || state === 'wrong' || entered
          ? <CodeFields email={email} value={entered} onChange={setEntered} wrong={state === 'wrong'} />
          : <p>Prijava je istekla. Na <b className="font-semibold">{email}</b> stići će novi kod. Podaci i ključ ostaju kakvi jesu.</p>}
        {state === 'failed' && <Notice>{PROBLEMS.signIn}</Notice>}
        <Actions>
          <Button variant="plain" className="px-3" onClick={close}>Odustani</Button>
          <Button variant="primary" type="submit" className="px-[18px]" aria-disabled={state === 'busy'}>{state === 'asking' || state === 'wrong' ? 'Prijavi se' : 'Pošalji kod'}</Button>
        </Actions>
      </form>
    </Dialog>
  )
}
