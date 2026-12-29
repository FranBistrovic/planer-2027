import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { countRecords, createBackup, importBackup, markBackedUp, restoreBeforeImport } from '../src/data/backup'
import { addPages, saveBook } from '../src/data/books'
import { BACKUP_TABLES, BACKUP_VERSION, keyFields, parseBackup, upgradeData, type TableData } from '../src/data/backupFormat'
import { addCategory, listCategories } from '../src/data/categories'
import { saveWatched } from '../src/data/cinema'
import { db } from '../src/data/db'
import { addDrink } from '../src/data/drinks'
import { markDose, recordAsNeeded, saveMedication, setMedicationState } from '../src/data/medications'
import { saveDeal, setDealDone } from '../src/data/deals'
import { addMoneyCategory, addRepayment, saveBalance, saveDebt, saveEntry, saveTransfer } from '../src/data/money'
import { setMood, setMoodText } from '../src/data/moods'
import { saveSteps } from '../src/data/steps'
import { pendingNote, saveNote } from '../src/data/notes'
import { saveName } from '../src/data/settings'
import { saveSleep } from '../src/data/sleep'
import { addTask, updateTask } from '../src/data/tasks'
import { saveWish } from '../src/data/wishes'
import { addWorkout } from '../src/data/workouts'
import { formatMoment } from '../src/domain/dates'

const DAY = '2027-01-14'
const dataTables = () => db.tables.filter((t) => t.name !== 'importBackup')

async function dump(): Promise<TableData> {
  return Object.fromEntries(await Promise.all(dataTables().map(async (t) => [t.name, await t.toArray()])))
}

async function clearAll() {
  await db.delete()
  await db.open()
}

/** Barem jedan zapis u svakoj tablici, gdje je moguće istim putem kao u aplikaciji. */
async function fillAll() {
  await saveName('Test Čćđšž')
  await saveSleep({ date: DAY, bedTime: '23:30', wakeTime: '07:00' })
  await saveSleep({ date: '2026-12-28', bedTime: '00:30', wakeTime: '08:05' })
  await addDrink(DAY, 200)
  await addDrink(DAY, 350)
  await addWorkout(DAY, { type: 'Pilates', durationMin: 45, intensity: 2, note: undefined })
  await addWorkout(DAY, { type: 'Joga', durationMin: 30, intensity: 1, note: 'prvi\n"redak" \\ 🌙' })
  await db.dayNotes.put({ date: DAY, text: 'Bilješka čćđšž', updatedAt: 5 })
  await saveSteps(DAY, 10_432)
  await setMood(DAY, 4)
  await setMoodText(DAY, 'Rečenica čćđšž')
  await setMood('2027-01-13', 1)
  await db.goals.put({ from: DAY, sleepGoalMin: 450, waterGoalMl: 1800, stepGoal: 8000, updatedAt: 3 })
  const categoryId = await addCategory({ name: 'Vlastita', icon: 'star', shade: 2 })
  const done = await addTask({ title: 'Gotova', categoryId, date: DAY, time: '14:30', note: 'x' })
  await updateTask(done, { doneDate: DAY })
  await addTask({ title: 'Bez datuma', categoryId })
  await db.events.bulkAdd([
    { id: 'e1', title: 'Cijeli dan', date: DAY, categoryId, excludedDates: [], updatedAt: 1 },
    {
      id: 'e2', title: 'Niz', date: DAY, endDate: '2027-01-15', startTime: '09:00', endTime: '10:30', categoryId, note: 'n',
      recurrence: { freq: 'weekly', until: '2027-06-30' }, excludedDates: ['2027-01-21'], updatedAt: 2,
    },
    { id: 'e3', title: 'Ispit', date: DAY, categoryId, studyKind: 'exam', excludedDates: [], updatedAt: 3 },
  ])
  const reading = await saveBook(undefined, { title: 'Čitam', status: 'reading', totalPages: 300, coverShade: 3 }, DAY)
  await addPages(reading.id, 40, DAY)
  await db.books.bulkAdd([
    { id: 'b1', title: 'Samo naslov', status: 'read', coverShade: 6, quotes: [], createdAt: 1, updatedAt: 1 },
    {
      id: 'b2', title: 'Sve', author: 'A', status: 'read', totalPages: 120, coverShade: 1, finishedDate: DAY, rating: 5, impression: 'i',
      quotes: ['prvi', 'drugi'], createdAt: 2, updatedAt: 3,
    },
  ])
  // Veće od jednog dijela pri pretvorbi, sa svim vrijednostima bajta i neparnom duljinom.
  const image = Uint8Array.from({ length: 100_001 }, (_, i) => (i * 7) % 256)
  await db.covers.add({ bookId: 'b2', data: image.buffer, mime: 'image/jpeg', updatedAt: 1 })
  await saveWish(undefined, { kind: 'travel', title: 'Samo naslov', shade: 1 })
  await db.wishes.bulkAdd([
    { id: 'z1', kind: 'travel', title: 'Uplaćeno', shade: 2, priceCents: 30_000, paid: { cents: 32_050, arrival: '2026-12-30', departure: '2027-01-02' }, createdAt: 1, updatedAt: 1 },
    { id: 'z2', kind: 'travel', title: 'Uplaćeno bez podataka', shade: 2, paid: {}, createdAt: 2, updatedAt: 1 },
  ])
  await saveWish(undefined, {
    kind: 'thing', title: 'Sve čćđšž', note: 'prvi\ndrugi', url: 'https://example.com/a?b=c', priceCents: 123_456, shade: 6, fulfilledDate: DAY,
  }, { data: image.slice(0, 50_001).buffer, mime: 'image/jpeg' })
  await saveWatched(undefined, { kind: 'film', title: 'Samo naslov', shade: 1, viewing: {} })
  await saveWatched(undefined, {
    kind: 'film', title: 'Sve čćđšž', shade: 6, place: 'cinema', companions: ['Đurđa', 'Vito'], impression: 'prvi\ndrugi', viewing: { watchedDate: DAY, rating: 5 },
  }, { data: image.slice(0, 60_002).buffer, mime: 'image/jpeg' })
  await db.watched.add({
    id: 's', kind: 'series', title: 'Serija', shade: 3, place: 'home', alone: true, seasons: [{ id: '1', number: 1, watchedDate: '2026-12-31', rating: 4 }, { id: '2' }],
    createdAt: 1, updatedAt: 1,
  })
  await addMoneyCategory('expense', { name: 'Vlastita čćđšž', icon: 'heart', shade: 2 })
  for (const kind of ['expense', 'income'] as const) {
    const category = (await db.moneyCategories.toArray()).filter((c) => c.kind === kind).at(-1)!
    await saveEntry(undefined, { kind, amountCents: 123_456, date: DAY, categoryId: category.id, note: kind === 'income' ? 'prvi "redak"' : undefined })
  }
  await saveBalance('account', -4210, DAY)
  await saveBalance('other', 0, DAY)
  await saveTransfer(undefined, { from: 'account', to: 'wallet', amountCents: 2000, date: DAY, note: 'Bankomat' }, DAY)
  for (const direction of ['owe', 'lent'] as const) await saveDebt(undefined, { direction, person: 'Đurđa', amountCents: 5000, date: DAY, ...(direction === 'owe' && { dueDate: '2027-02-01', note: 'x', place: 'wallet' }) })
  for (const debt of await db.debts.toArray()) {
    const category = (await db.moneyCategories.toArray()).find((c) => c.kind === 'expense')!
    await addRepayment(debt.id, debt.direction === 'owe' ? { amountCents: 1000, date: DAY, place: 'account', categoryId: category.id } : { amountCents: 5000, date: DAY })
  }
  await saveDeal(undefined, { kind: 'both', title: 'Samo naslov' })
  await saveDeal(undefined, { kind: 'mine', title: 'Sve čćđšž', person: 'Vito', dueDate: DAY, note: 'prvi\ndrugi' })
  await setDealDone((await db.deals.toArray()).find((d) => d.person)!.id, DAY)
  const scheduled = await saveMedication({
    name: 'Lijek A', note: 'uz doručak', kind: 'scheduled', amount: '1 tableta',
    slots: [{ part: 'morning', time: '08:00' }, { part: 'evening' }], days: [0, 3], start: '2026-12-01', end: '2027-12-31',
  })
  await setMedicationState(scheduled, 'paused')
  const medication = (await db.medications.get(scheduled))!
  await markDose({ medication, part: 'morning', amount: '1 tableta' }, DAY)
  const loose = await saveMedication({ name: 'Lijek C', kind: 'asNeeded', slots: [], start: DAY })
  await recordAsNeeded(loose, DAY, '21:15')
}

async function exported(): Promise<string> {
  const { json, exportedAt } = await createBackup()
  await markBackedUp(exportedAt)
  return json
}

function parsed(json: string) {
  const result = parseBackup(json)
  if (!result.ok) throw new Error(result.reason)
  return result.backup
}

beforeEach(clearAll)

describe('sve tablice', () => {
  it('kopija obuhvaća svaku tablicu iz sheme', () => {
    // Pada ako se tablica doda u db.ts, a ne u data/backupFormat.ts.
    expect([...BACKUP_TABLES].sort()).toEqual(dataTables().map((t) => t.name).sort())
    expect(BACKUP_VERSION).toBe(db.verno)
    for (const name of BACKUP_TABLES) expect(keyFields(name), name).toEqual([db.table(name).schema.primKey.keyPath].flat())
    // Svaka je tablica dodana u nekoj verziji, inače bi kopija starije sheme ostala bez nje.
    expect(Object.keys(upgradeData({}, 0)).sort()).toEqual([...BACKUP_TABLES].sort())
  })

  it('unos, izvoz, brisanje svega i uvoz vraćaju svaki zapis', async () => {
    await fillAll()
    const json = await exported()
    const before = await dump()
    // Pada ako nova tablica nema probni zapis, pa se ne bi ni provjerila.
    for (const [table, records] of Object.entries(before)) expect(records.length, table).toBeGreaterThan(0)
    expect(JSON.parse(json).data).not.toHaveProperty('importBackup')

    await clearAll()
    expect(await db.tasks.count()).toBe(0)
    expect(await dump()).not.toEqual(before)

    const backup = parsed(json)
    expect(countRecords(backup.data)).toBe(Object.values(before).flat().length - 1)
    await importBackup(backup)
    const after = await dump()
    expect(Object.keys(after)).toEqual(Object.keys(before))
    for (const table of Object.keys(before)) expect(after[table], table).toEqual(before[table])
    // toEqual za međuspremnike uspoređuje i sadržaj, no slika je dovoljno važna za izravnu provjeru.
    const image = new Uint8Array((await db.covers.get('b2'))!.data)
    expect(image).toHaveLength(100_001)
    expect(image.every((value, i) => value === (i * 7) % 256)).toBe(true)
    const [wishImage] = await db.wishImages.toArray()
    expect(new Uint8Array(wishImage.data)).toEqual(image.slice(0, 50_001))
    const [poster] = await db.posters.toArray()
    expect(new Uint8Array(poster.data)).toEqual(image.slice(0, 60_002))
  })

  it('prazan planer također se može spremiti i vratiti', async () => {
    const json = await exported()
    const before = await dump()
    await fillAll()
    await importBackup(parsed(json))
    expect(await dump()).toEqual(before)
  })
})

describe('datum zadnje kopije', () => {
  it('izrada datoteke ga ne mijenja, a potvrda sprema baš njezin datum', async () => {
    const before = await db.settings.get('settings')
    const { json, exportedAt } = await createBackup()
    expect(await db.settings.get('settings')).toEqual(before)
    expect(parsed(json).exportedAt).toBe(exportedAt)
    await markBackedUp(exportedAt)
    expect(await db.settings.get('settings')).toEqual({ ...before, lastBackupAt: exportedAt })
  })

  it('prikazuje se prema lokalnom satu', () => {
    expect(formatMoment(new Date(2027, 0, 4, 9, 5).getTime())).toBe('4. siječnja 2027. u 09:05')
  })
})

describe('neispravna datoteka', () => {
  let json: string
  beforeEach(async () => {
    await fillAll()
    json = await exported()
  })

  type Raw = Record<string, any>
  const changed = (change: (raw: Raw) => void) => {
    const raw = JSON.parse(json)
    change(raw)
    return JSON.stringify(raw)
  }

  it('prekinuta na bilo kojem mjestu ne prolazi', () => {
    expect(parseBackup(json).ok).toBe(true)
    for (let i = 0; i < 60; i++) expect(parseBackup(json.slice(0, Math.floor((json.length * i) / 60))).ok).toBe(false)
    expect(parseBackup(json.slice(0, -1)).ok).toBe(false)
  })

  it.each<[string, (raw: Raw) => void]>([
    ['druga aplikacija', (r) => { r.app = 'nešto' }],
    ['bez datuma', (r) => { delete r.exportedAt }],
    ['bez podataka', (r) => { delete r.data }],
    ['verzija 0', (r) => { r.schemaVersion = 0 }],
    ['tablica nedostaje', (r) => { delete r.data.medicationIntakes }],
    ['nepoznata tablica', (r) => { r.data.nepoznato = [] }],
    ['tablica nije popis', (r) => { r.data.tasks = {} }],
    ['zapis nije objekt', (r) => { r.data.tasks[0] = null }],
    ['zapis bez obaveznog polja', (r) => { delete r.data.tasks[0].title }],
    ['nepostojeći datum', (r) => { r.data.sleep[0].date = '2027-02-30' }],
    ['neispravno vrijeme', (r) => { r.data.sleep[0].bedTime = '25:00' }],
    ['broj kao tekst', (r) => { r.data.drinks[0].ml = '200' }],
    ['nepoznato doba dana', (r) => { r.data.medicationPlans[0].slots = [{ part: 'x' }] }],
    ['nepoznata vrsta događaja', (r) => { r.data.events[0].studyKind = 'x' }],
    ['nepoznato raspoloženje', (r) => { r.data.moods[0].score = 6 }],
    ['previše koraka', (r) => { r.data.steps[0].count = 100_001 }],
    ['necijeli koraci', (r) => { r.data.steps[0].count = 1.5 }],
    ['ciljevi bez koraka', (r) => { delete r.data.goals[0].stepGoal }],
    ['nepoznato stanje knjige', (r) => { r.data.books[0].status = 'x' }],
    ['nula stranica', (r) => { r.data.bookPages[0].pages = 0 }],
    ['oštećena slika', (r) => { r.data.covers[0].data = '***' }],
    ['oštećena slika želje', (r) => { r.data.wishImages[0].data = '***' }],
    ['nepoznat dio želja', (r) => { r.data.wishes[0].kind = 'x' }],
    ['necijela cijena', (r) => { r.data.wishes[0].priceCents = 1.5 }],
    ['necijela plaćena cijena', (r) => { r.data.wishes[0].paid = { cents: 1.5 } }],
    ['nepostojeći datum dolaska', (r) => { r.data.wishes[0].paid = { arrival: '2027-02-30' } }],
    ['poveznica koja nije web-adresa', (r) => { r.data.wishes[0].url = 'javascript:alert(1)' }],
    ['nepoznata vrsta unosa', (r) => { r.data.moneyEntries[0].kind = 'x' }],
    ['necijeli iznos', (r) => { r.data.moneyEntries[0].amountCents = 0.5 }],
    ['iznos nula', (r) => { r.data.moneyEntries[0].amountCents = 0 }],
    ['kategorija novca bez naziva', (r) => { delete r.data.moneyCategories[0].name }],
    ['nepoznata vrsta gledanja', (r) => { r.data.watched[0].kind = 'x' }],
    ['serija bez sezona', (r) => { r.data.watched.find((w: { kind: string }) => w.kind === 'series').seasons = [] }],
    ['film sa sezonama', (r) => { r.data.watched.find((w: { kind: string }) => w.kind === 'film').seasons = [{ id: 'x' }] }],
    ['ocjena izvan raspona', (r) => { r.data.watched[0].rating = 6 }],
    ['oštećen plakat', (r) => { r.data.posters[0].data = '***' }],
    ['dvostruki ključ', (r) => { r.data.drinks.push(r.data.drinks[0]) }],
    ['dvostruki složeni ključ', (r) => { r.data.medicationPlans.push(r.data.medicationPlans[0]) }],
    ['nepoznato mjesto', (r) => { r.data.moneyPlaces[0].id = 'x' }],
    ['necijelo stanje mjesta', (r) => { r.data.moneyPlaces[0].baseCents = 0.5 }],
    ['premještanje na isto mjesto', (r) => { r.data.moneyTransfers[0].to = 'account' }],
    ['dug bez osobe', (r) => { delete r.data.debts[0].person }],
    ['povrat nula', (r) => { r.data.repayments[0].amountCents = 0 }],
    ['nepoznata vrsta dogovora', (r) => { r.data.deals[0].kind = 'x' }],
    ['necijelo stanje računa', (r) => { r.data.settings[0].accountBaseCents = 0.5 }],
    ['bez postavki', (r) => { r.data.settings = [] }],
  ])('%s', (_, change) => {
    expect(parseBackup(changed(change))).toEqual({ ok: false, reason: 'invalid' })
  })

  it('prazna, tekstualna i novija', () => {
    for (const bad of ['', 'tekst', 'null', '[]', '{}', '1']) expect(parseBackup(bad)).toEqual({ ok: false, reason: 'invalid' })
    expect(parseBackup(changed((r) => { r.schemaVersion = BACKUP_VERSION + 1; r.data.novo = 'x' }))).toEqual({ ok: false, reason: 'newer' })
  })

  it('greška usred zamjene ne mijenja ništa, ni ranije stanje prije uvoza', async () => {
    await importBackup(parsed(json))
    const before = await dump()
    const kept = await db.importBackup.toArray()
    const backup = parsed(json)
    // Zadnja tablica pada na dvostrukom ključu, kad su ostale već zamijenjene.
    const last = dataTables().at(-1)!.name
    backup.data.tasks = []
    backup.data[last] = [backup.data[last][0], backup.data[last][0]]
    await expect(importBackup(backup)).rejects.toThrow()
    expect(await dump()).toEqual(before)
    expect(await db.importBackup.toArray()).toEqual(kept)
  })

  it('ako stanje prije uvoza ne stane na uređaj, uvoz se ne događa', async () => {
    const before = await dump()
    const put = vi.spyOn(db.importBackup, 'put').mockRejectedValue(new DOMException('', 'QuotaExceededError'))
    await expect(importBackup(parsed(changed((r) => { r.data.tasks = [] })))).rejects.toThrow()
    put.mockRestore()
    expect(await dump()).toEqual(before)
  })
})

describe('stanje prije uvoza', () => {
  it('vraća se svaki zapis, čuva se samo zadnje i ostaje nakon vraćanja', async () => {
    const empty = await exported()
    await fillAll()
    const before = await dump()
    await importBackup(parsed(empty))
    await addTask({ title: 'Nakon uvoza', categoryId: 'k' })
    await restoreBeforeImport()
    expect(await dump()).toEqual(before)
    expect(await db.importBackup.count()).toBe(1)

    await db.tasks.clear()
    const second = await dump()
    await importBackup(parsed(empty))
    expect(await db.importBackup.count()).toBe(1)
    await restoreBeforeImport()
    expect(await dump()).toEqual(second)
  })

  it('stanje spremljeno u starijoj shemi dobiva nove tablice', async () => {
    const { settings: [settings], categories } = await dump()
    // Prije sheme 4 kategorija Faks nije imala oznaku.
    const unmarked = categories.map((c) => { const { isStudy: _, ...rest } = c as Record<string, unknown>; return rest })
    const newer = ['medications', 'medicationPlans', 'medicationIntakes', 'steps', 'moods', 'goals', 'bookPages', 'wishes', 'wishImages', 'moneyEntries', 'moneyCategories', 'watched', 'posters', 'moneyPlaces', 'moneyTransfers', 'debts', 'repayments', 'deals']
    const data = Object.fromEntries(BACKUP_TABLES.filter((t) => !newer.includes(t)).map((t) => [t, []])) as TableData
    Object.assign(data, {
      settings: [{ ...settings, sleepGoalMin: 450, waterGoalMl: 1800 }], categories: unmarked, dayNotes: [{ date: DAY, text: 'staro', updatedAt: 1 }],
    })
    await fillAll()
    await db.importBackup.put({ id: 'importBackup', createdAt: 1, schemaVersion: 1, data: data as Record<string, unknown[]>, updatedAt: 1 })
    await restoreBeforeImport()
    expect(await dump()).toEqual({
      ...data,
      categories,
      settings: [settings],
      medications: [], medicationPlans: [], medicationIntakes: [], steps: [], moods: [], bookPages: [], wishes: [], wishImages: [], moneyEntries: [], watched: [], posters: [],
      moneyPlaces: [], moneyTransfers: [], debts: [], repayments: [], deals: [],
      moneyCategories: expect.objectContaining({ length: 12 }),
      goals: [{ from: '0001-01-01', sleepGoalMin: 450, waterGoalMl: 1800, stepGoal: 10_000, updatedAt: expect.any(Number) }],
    })
  })

  it('bez spremljenog stanja ne mijenja ništa', async () => {
    const before = await dump()
    await expect(restoreBeforeImport()).rejects.toThrow()
    expect(await dump()).toEqual(before)
  })

  it('bilješka koja još čeka upis ulazi u stanje prije uvoza, a ne u uvezene podatke', async () => {
    const empty = await exported()
    saveNote(DAY, 'zadnji znakovi')
    await importBackup(parsed(empty))
    expect(pendingNote(DAY)).toBeUndefined()
    expect(await db.dayNotes.count()).toBe(0)
    await restoreBeforeImport()
    expect((await db.dayNotes.get(DAY))?.text).toBe('zadnji znakovi')
  })
})

it.each([1, 2, 3, 4, 5, 6, 7, 8])('kopija sheme %i uvozi se bez gubitka', async (schemaVersion) => {
  // Doslovne datoteke objavljenih verzija; ne smiju se mijenjati zajedno s kodom.
  const stamp = { createdAt: 1, updatedAt: 1 }
  const data = {
    sleep: [{ date: DAY, bedTime: '23:30', wakeTime: '07:00', updatedAt: 1 }],
    drinks: [{ id: 'd', date: DAY, ml: 700, ...stamp }],
    workouts: [{ id: 'w', date: DAY, type: 'Joga', durationMin: 30, intensity: 1, ...stamp }],
    dayNotes: [{ date: DAY, text: 'bilješka', updatedAt: 1 }],
    events: [{ id: 'e', title: 'e', date: DAY, categoryId: 'k', excludedDates: [], updatedAt: 1 }],
    categories: [{ id: 'k', name: 'Vlastita', shade: 2, icon: 'star', order: 0, isTraining: false, updatedAt: 1 }],
    tasks: [{ id: 't', title: 't', categoryId: 'k', date: DAY, time: '14:30', ...stamp }],
    books: [{ id: 'b', title: 'b', coverShade: 1, quotes: ['c'], ...stamp }],
    covers: [{ bookId: 'b', data: 'AQID', mime: 'image/jpeg', updatedAt: 1 }],
    settings: [{ id: 'settings', name: 'x', sleepGoalMin: 450, waterGoalMl: 1800, theme: 'tamna', reduceTransparency: true, firstUsedAt: 1, updatedAt: 1 }],
  }
  const medications = {
    medications: [{ id: 'm', name: 'Lijek A', ...stamp }],
    medicationPlans: [{ medicationId: 'm', from: DAY, state: 'active', kind: 'scheduled', slots: [{ part: 'morning' }], start: DAY, updatedAt: 1 }],
    medicationIntakes: [{ id: 'i', medicationId: 'm', date: DAY, part: 'morning', time: '08:00', ...stamp }],
  }
  if (schemaVersion >= 2) Object.assign(data, medications)
  const { sleepGoalMin, waterGoalMl, ...own8 } = data.settings[0]
  // Od 0.8.0 u shemi 7 moglo je biti upisano i stanje računa.
  const settings = { ...own8, ...(schemaVersion >= 7 && { accountBaseCents: 123_457 }) }
  const goals = [{ from: '0001-01-01', sleepGoalMin, waterGoalMl, stepGoal: 10_000, updatedAt: 1 }]
  const selfCare = { steps: [{ date: DAY, count: 9000, updatedAt: 1 }], moods: [{ date: DAY, score: 4, text: 'r', updatedAt: 1 }] }
  if (schemaVersion >= 3) Object.assign(data, selfCare, { goals, settings: [settings] })
  const marked = { id: 'f', name: 'Faks', shade: 1, icon: 'cap', order: 1, isTraining: false, isStudy: true, updatedAt: 1 }
  const own = data.categories
  if (schemaVersion >= 4) Object.assign(data, { categories: [...own, marked] })
  const books = [{ id: 'b', title: 'b', status: 'reading', totalPages: 90, coverShade: 1, quotes: ['c'], ...stamp }]
  if (schemaVersion >= 5) Object.assign(data, { books, bookPages: [{ id: 'p', bookId: 'b', date: DAY, pages: 40, ...stamp }] })
  if (schemaVersion >= 6) {
    Object.assign(data, {
      wishes: [{ id: 'z', kind: 'thing', title: 'z', url: 'https://example.com/', priceCents: 1250, shade: 3, ...stamp }],
      wishImages: [{ wishId: 'z', data: 'BAU=', mime: 'image/jpeg', updatedAt: 1 }],
    })
  }
  const money = [{ id: 'nk', name: 'Vlastita', kind: 'expense', icon: 'star', shade: 2, order: 0, updatedAt: 1 }]
  if (schemaVersion >= 7) {
    Object.assign(data, { moneyEntries: [{ id: 'n', kind: 'expense', amountCents: 1250, date: DAY, categoryId: 'nk', ...stamp }], moneyCategories: money })
  }
  if (schemaVersion >= 8) Object.assign(data, { watched: [{ id: 'g', kind: 'film', title: 'g', shade: 1, ...stamp }], posters: [] })
  await fillAll()
  await importBackup(parsed(JSON.stringify({ app: 'planer-2027', schemaVersion, exportedAt: 1, data })))
  const { categories, moneyCategories, ...rest } = await dump()
  // Prije sheme 7 samo početne kategorije novca, kao i pri migraciji baze.
  if (schemaVersion >= 7) expect(moneyCategories).toEqual(money)
  else expect(moneyCategories).toHaveLength(12)
  expect(moneyCategories).not.toContainEqual(expect.objectContaining({ name: 'Vlastita čćđšž' }))
  // Bez kategorije Faks stvara se nova, kao i pri migraciji baze.
  expect(categories.filter((c) => !('isStudy' in c))).toEqual(own)
  expect(categories.filter((c) => 'isStudy' in c)).toMatchObject([{ name: 'Faks', order: 1, isStudy: true }])
  const { categories: _, moneyCategories: __, ...others } = data as typeof data & { moneyCategories?: unknown }
  expect(rest).toEqual({
    medications: [], medicationPlans: [], medicationIntakes: [], steps: [], moods: [], bookPages: [], wishes: [], moneyEntries: [], watched: [], posters: [],
    moneyPlaces: [], moneyTransfers: [], debts: [], repayments: [], deals: [],
    ...others,
    // Stanje računa postaje stanje mjesta Račun, a unosi bez mjesta mu već pripadaju.
    ...(schemaVersion >= 7 && { moneyPlaces: [{ id: 'account', baseCents: 123_457, updatedAt: 1 }] }),
    wishImages: schemaVersion >= 6 ? [{ wishId: 'z', data: new Uint8Array([4, 5]).buffer, mime: 'image/jpeg', updatedAt: 1 }] : [],
    // Prije sheme 5 sve su knjige bile na polici.
    books: schemaVersion >= 5 ? books : [{ ...data.books[0], status: 'read' }],
    covers: [{ ...data.covers[0], data: new Uint8Array([1, 2, 3]).buffer }],
    settings: [settings],
    goals,
  })
})

it('ime: razmaci se režu, a prazno se uklanja; ostale postavke ostaju', async () => {
  const before = (await db.settings.get('settings'))!
  await saveName('  Test  ')
  expect(await db.settings.get('settings')).toEqual({ ...before, name: 'Test', updatedAt: expect.any(Number) })
  await saveName('   ')
  expect(await db.settings.get('settings')).not.toHaveProperty('name')
  expect(await listCategories()).toHaveLength(7)
})
