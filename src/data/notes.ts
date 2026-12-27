import type { DateStr } from '../domain/dates'
import { db } from './db'

/**
 * Upis u bazu je asinkron, pa bi ga naglo zatvaranje moglo prekinuti. Zato svaki
 * znak prvo ide u localStorage (sinkrono), a odande malo kasnije u bazu. Što nije
 * stiglo u bazu, upisuje se pri sljedećem pokretanju.
 */
const PREFIX = 'planer-2027:biljeska:'
const DELAY = 400

const pending = new Map<DateStr, string>()
let timer: ReturnType<typeof setTimeout> | undefined

function store(action: (storage: Storage) => void) {
  try {
    action(localStorage)
  } catch {
    // Bez localStoragea (npr. nema mjesta) bilješka i dalje ide u bazu.
  }
}

/** Tekst koji još nije potvrđeno spremljen u bazu. */
export const pendingNote = (date: DateStr) => pending.get(date)

export function saveNote(date: DateStr, text: string) {
  pending.set(date, text)
  store((s) => s.setItem(PREFIX + date, text))
  clearTimeout(timer)
  timer = setTimeout(() => { flushNotes().catch(console.error) }, DELAY)
}

/** Upisuje sve što čeka. Neuspjeli upis ostaje na čekanju. */
export async function flushNotes() {
  clearTimeout(timer)
  await Promise.all([...pending].map(async ([date, text]) => {
    if (text.trim()) await db.dayNotes.put({ date, text, updatedAt: Date.now() })
    else await db.dayNotes.delete(date)
    // U međuvremenu je možda upisan noviji tekst; on čeka svoj red.
    if (pending.get(date) !== text) return
    pending.delete(date)
    store((s) => s.removeItem(PREFIX + date))
  }))
}

/** Poziva se jednom, pri pokretanju. */
export function recoverNotes(): Promise<void> {
  store((s) => {
    for (const key of Object.keys(s)) {
      if (key.startsWith(PREFIX)) pending.set(key.slice(PREFIX.length), s.getItem(key)!)
    }
  })
  const flushWhenHidden = () => {
    if (document.visibilityState === 'hidden') flushNotes().catch(console.error)
  }
  document.addEventListener('visibilitychange', flushWhenHidden)
  window.addEventListener('pagehide', () => { flushNotes().catch(console.error) })
  return flushNotes()
}
