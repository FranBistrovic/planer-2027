import { useSyncExternalStore } from 'react'
import { BACKUP_TABLES } from '../data/backupFormat'
import { db } from '../data/db'
import { canUndo, clearUndo, showToast } from '../ui/toast'
import { SYNC_URL } from './config'
import { newKey } from './crypto'
import { conflictMessage } from './describe'
import type { Blocked, Conflict, Unlocked } from './engine'
import type { AskCode, Session, SessionView } from './session'

/**
 * Stanje sinkronizacije za sučelje. Bez uključene sinkronizacije ne učitava se ni
 * Dexie Cloud ni njegova baza, i nema nijednog zahtjeva prema internetu.
 */
export interface SyncState extends SessionView {
  on: boolean
  blocked?: Blocked
  /** Broj zapisa kojih ovdje više nema, uz `blocked: 'deletions'`. */
  missing: number
  clockOff: boolean
  /** Baza sinkronizacije na ovom uređaju nije se otvorila. */
  failed?: boolean
  /** Zatražena je usporedba iz poruke. */
  comparing: boolean
}

const OFF: SyncState = { on: false, connection: 'ok', total: 0, pending: 0, conflicts: [], missing: 0, clockOff: false, comparing: false }
const FLAG = 'planer-2027:sinkronizacija'

let state = OFF
let session: Session | undefined
const listeners = new Set<() => void>()

function update(change: Partial<SyncState>) {
  state = { ...state, ...change }
  listeners.forEach((notify) => notify())
}
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
export const useSync = () => useSyncExternalStore(subscribe, () => state)

export const needsAttention = ({ on, blocked, clockOff, conflicts, connection, failed }: SyncState) =>
  on && (!!blocked || !!failed || clockOff || conflicts.length > 0 || connection === 'license' || connection === 'signin')

export const isAvailable = !!SYNC_URL

function deviceName() {
  const { userAgent, maxTouchPoints } = navigator
  if (/iPhone/.test(userAgent)) return 'iPhone'
  // iPad se predstavlja kao Mac, ali Mac nema dodirni zaslon.
  if (/iPad/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)) return 'iPad'
  return 'laptop'
}

const TYPING_MS = 30_000
let lastInput = 0

/** Zapis se ne smije zamijeniti dok ga korisnica uređuje. */
function isEditing() {
  if (canUndo() || document.querySelector('dialog[open]:not([data-idle])')) return true
  return Date.now() - lastInput < TYPING_MS && !!document.activeElement?.matches('input, textarea, select')
}
const noteInput = () => { lastInput = Date.now() }

function announce(conflicts: Conflict[]) {
  showToast(conflictMessage(conflicts), undefined, {
    label: 'Usporedi',
    run: () => {
      location.hash = '#/postavke'
      update({ comparing: true })
    },
  })
}
export const setComparing = (comparing: boolean) => update({ comparing })

async function open(fresh: boolean): Promise<Session> {
  const { Session, clearLeftovers } = await import('./session')
  if (fresh) await clearLeftovers()
  document.addEventListener('input', noteInput, true)
  const opened: Session = new Session(db, SYNC_URL!, {
    device: deviceName(), held: isEditing, onConflicts: announce,
    onView: (view) => {
      const { blocked, missing, clockOff } = opened.engine
      update({ ...view, blocked, missing, clockOff })
    },
  })
  return opened
}

/** Pri pokretanju, i samo ako je na ovom uređaju uključena. */
export async function startSync(): Promise<void> {
  if (!SYNC_URL) return
  window.addEventListener('storage', (event) => {
    if (event.key !== FLAG) return
    // Uključeno ili isključeno na drugoj kartici.
    if (event.newValue) void resume()
    else {
      void session?.close()
      session = undefined
      update(OFF)
    }
  })
  await resume()
}

async function resume() {
  if (session || !localStorage.getItem(FLAG)) return
  update({ ...OFF, on: true })
  try {
    session = await open(false)
    if (await session.engine.resume()) return
    // Uključivanje je prekinuto prije kraja, pa ovdje još nema ključa.
    localStorage.removeItem(FLAG)
    await cancelSetup()
  } catch (error) {
    console.error(error)
    update({ failed: true })
  }
}

// Uključivanje, korak po korak. Dok ne završi, planer i oblak ostaju kakvi su bili.

/** Prijava. Vraća je li u oblaku već neki planer. */
export async function signIn(email: string, askCode: AskCode): Promise<'new' | 'existing'> {
  session ??= await open(true)
  await session.signIn(email, askCode)
  return await session.pull() ? 'existing' : 'new'
}

/** Ponovna prijava kad je prethodna istekla. */
export const signInAgain = (askCode: AskCode) => session!.signIn(state.email!, askCode)

export const createKey = newKey

/** Zastavica ide prva: nakon prekida pri pokretanju se vidi je li uključivanje završeno. */
async function activate<T>(work: () => Promise<T>, done: (result: T) => boolean): Promise<T> {
  localStorage.setItem(FLAG, 'da')
  try {
    const result = await work()
    if (done(result)) {
      update({ on: true })
      session!.refresh()
    } else localStorage.removeItem(FLAG)
    return result
  } catch (error) {
    localStorage.removeItem(FLAG)
    throw error
  }
}

export const enableFirst = (key: Uint8Array<ArrayBuffer>) => activate(() => session!.engine.start(key), (r) => r === 'started')

export const unlock = (code: string): Promise<Unlocked> => session!.engine.unlock(code)
export const isPlannerEmpty = () => session!.engine.isPlannerEmpty()
/** Broji isto što i `unlock` u oblaku: sve osim postavki. */
export const countLocal = async () =>
  (await Promise.all(BACKUP_TABLES.filter((t) => t !== 'settings').map((t) => db.table(t).count()))).reduce((a, b) => a + b, 0)

export async function download(key: Uint8Array<ArrayBuffer>, progress: (done: number, all: number) => void, signal: AbortSignal) {
  await activate(() => session!.engine.adopt(key, progress, signal), () => true)
  // Staro "Poništi" vratilo bi zapis u planer kojeg više nema.
  clearUndo()
}

/** Kad je ključ izgubljen: briše sadržaj oblaka, a planer na uređaju ostaje. */
export const wipeCloud = () => session!.wipe()

export async function cancelSetup(): Promise<void> {
  const cancelled = session
  session = undefined
  update(OFF)
  await cancelled?.remove()
}

// Dok je uključena

export const showKey = () => session!.engine.code()
export const restoreMissing = () => session!.engine.restoreMissing()
export const confirmDeletions = () => session!.engine.allowDeletions()
export const compareWith = (conflict: Conflict) => session!.engine.currentOf(conflict)
export const keepCurrent = (id: string) => session!.engine.dismiss(id)
export const restoreSaved = (id: string) => session!.engine.restore(id)

/** Uklanja ključ i bazu oblaka s ovog uređaja. Planer ostaje cijel. */
export async function disableSync(): Promise<void> {
  localStorage.removeItem(FLAG)
  document.removeEventListener('input', noteInput, true)
  await cancelSetup()
}
