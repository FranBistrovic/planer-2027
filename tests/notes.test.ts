import 'fake-indexeddb/auto'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const KEY = 'planer-2027:biljeska:2027-01-14'
const DAY = '2027-01-14'

class FakeStorage {
  [key: string]: unknown
  setItem(key: string, value: string) { this[key] = value }
  getItem(key: string) { return this[key] ?? null }
  removeItem(key: string) { delete this[key] }
}

/** Svježe učitani moduli = aplikacija pokrenuta iznova, uz isti localStorage i bazu. */
async function start() {
  vi.resetModules()
  const notes = await import('../src/data/notes')
  const { db } = await import('../src/data/db')
  return { ...notes, db }
}

beforeEach(() => {
  vi.stubGlobal('localStorage', new FakeStorage())
  vi.stubGlobal('document', { addEventListener: () => {} })
  vi.stubGlobal('window', { addEventListener: () => {} })
})

afterEach(async () => {
  const { db } = await start()
  await db.delete()
  vi.unstubAllGlobals()
})

it('tekst je odmah u localStorageu, a zatim u bazi', async () => {
  const app = await start()
  app.saveNote(DAY, 'prva')
  expect(localStorage.getItem(KEY)).toBe('prva')
  expect(app.pendingNote(DAY)).toBe('prva')
  await app.flushNotes()
  expect((await app.db.dayNotes.get(DAY))?.text).toBe('prva')
  expect(localStorage.getItem(KEY)).toBeNull()
  expect(app.pendingNote(DAY)).toBeUndefined()
  app.db.close()
})

it('nakon naglog zatvaranja bilješka se oporavi pri pokretanju', async () => {
  const first = await start()
  await first.db.dayNotes.put({ date: DAY, text: 'staro', updatedAt: 1 })
  first.saveNote(DAY, 'staro i novo')
  first.db.close() // zatvoreno prije upisa u bazu

  const second = await start()
  await second.recoverNotes()
  expect((await second.db.dayNotes.get(DAY))?.text).toBe('staro i novo')
  expect(localStorage.getItem(KEY)).toBeNull()
  second.db.close()
})

it('tekst upisan tijekom spremanja ne gubi se', async () => {
  const app = await start()
  app.saveNote(DAY, 'a')
  const flushing = app.flushNotes()
  app.saveNote(DAY, 'ab')
  await flushing
  expect(app.pendingNote(DAY)).toBe('ab')
  expect(localStorage.getItem(KEY)).toBe('ab')
  await app.flushNotes()
  expect((await app.db.dayNotes.get(DAY))?.text).toBe('ab')
  app.db.close()
})

it('neuspjeli upis ostaje na čekanju', async () => {
  const app = await start()
  await app.db.open()
  vi.spyOn(app.db.dayNotes, 'put').mockRejectedValueOnce(new Error('nema mjesta'))
  app.saveNote(DAY, 'važno')
  await expect(app.flushNotes()).rejects.toThrow('nema mjesta')
  expect(localStorage.getItem(KEY)).toBe('važno')
  await app.flushNotes()
  expect((await app.db.dayNotes.get(DAY))?.text).toBe('važno')
  app.db.close()
})

it('obrisan tekst briše zapis dana', async () => {
  const app = await start()
  app.saveNote(DAY, 'x')
  await app.flushNotes()
  app.saveNote(DAY, '  ')
  await app.flushNotes()
  expect(await app.db.dayNotes.count()).toBe(0)
  app.db.close()
})
