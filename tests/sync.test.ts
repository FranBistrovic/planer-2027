import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BACKUP_TABLES } from '../src/data/backupFormat'
import { PlannerDb } from '../src/data/db'
import { balancesOf } from '../src/domain/places'
import { codeToKey, keyToCode, newKey, openVault } from '../src/sync/crypto'
import { conflictMessage, differences, subject } from '../src/sync/describe'
import { KEEP_MS, SEND_DELAY, SEND_LIMIT, SYNC_STORES, SyncEngine, type Conflict, type SyncDb } from '../src/sync/engine'

const DAY = '2027-03-14'
const MINUTE = 60_000

/** Poslužitelj: pamti samo šifrirane retke. Kod istog retka vrijedi onaj koji je zadnji stigao. */
let server: Map<string, { id: string; i: string; d: Uint8Array }>
let devices: Device[]
let count = 0

class Device {
  planner = new PlannerDb(`planer-${++count}`)
  cloud = new Dexie(`oblak-${count}`) as SyncDb
  held = false
  ready = true
  conflicts: Conflict[] = []
  engine: SyncEngine
  private sent = new Map<string, string>()

  constructor(readonly name: string, schema?: number) {
    this.cloud.version(1).stores(SYNC_STORES)
    this.engine = new SyncEngine(this.planner, this.cloud, {
      device: name, schema, held: () => this.held, ready: () => this.ready, onConflicts: (found) => this.conflicts.push(...found),
    })
    devices.push(this)
  }

  /** Šalje svoje promijenjene retke, pa preuzima tuđe. */
  async exchange() {
    for (const row of await this.cloud.z.toArray()) if (this.sent.get(row.id) !== row.i) server.set(row.id, row)
    for (const id of this.sent.keys()) if (!(await this.cloud.z.get(id))) server.delete(id)
    await this.cloud.z.clear()
    await this.cloud.z.bulkPut([...server.values()])
    this.sent = new Map([...server.values()].map((r) => [r.id, r.i]))
  }

  task = (id = 't') => this.planner.tasks.get(id)
  async add(title: string, id = 't', extra = {}) {
    const [category] = await this.planner.categories.orderBy('id').toArray()
    await this.planner.tasks.put({ id, title, categoryId: category.id, date: DAY, createdAt: 1, updatedAt: Date.now(), ...extra })
  }
  rename = (title: string, id = 't') => this.planner.tasks.update(id, { title, updatedAt: Date.now() })
}

/** Svi pošalju i prime sve, dok se išta mijenja. */
async function settle(...only: Device[]) {
  const list = only.length ? only : devices
  for (let i = 0; i < 4; i++) for (const d of list) { await d.engine.round(); await d.exchange(); await d.engine.round() }
}

const dump = async ({ planner }: Device) => Object.fromEntries(await Promise.all(
  BACKUP_TABLES.filter((t) => t !== 'settings').map(async (t) => [t, await planner.table(t).toArray()])))

let key: Uint8Array<ArrayBuffer>
/** Uključuje iPad s jednom obavezom, pa prazan iPhone preuzme planer. */
async function pair(): Promise<[Device, Device]> {
  const a = new Device('iPad')
  const b = new Device('iPhone')
  await a.add('Prva')
  key = newKey()
  expect(await a.engine.start(key)).toBe('started')
  await a.exchange()
  await b.exchange()
  await b.engine.adopt(key)
  await settle()
  return [a, b]
}

beforeEach(() => {
  server = new Map()
  devices = []
  vi.spyOn(Date, 'now').mockReturnValue(1_805_000_000_000)
})
const pass = (ms: number) => vi.mocked(Date.now).mockReturnValue(Date.now() + ms)

afterEach(async () => {
  for (const d of devices) {
    await d.engine.stop()
    await d.planner.delete()
    await d.cloud.delete()
  }
  vi.restoreAllMocks()
})

describe('ključ i šifriranje', () => {
  it('kod se vraća u isti ključ, i uz zamjenjive znakove i razmake', async () => {
    for (let i = 0; i < 200; i++) {
      const key = newKey()
      const code = await keyToCode(key)
      expect(code).toMatch(/^([0-9A-HJKMNP-TV-Z]{4}-){13}[0-9A-HJKMNP-TV-Z]{4}$/)
      expect(await codeToKey(code)).toEqual(key)
      expect(await codeToKey(` ${code.toLowerCase().replaceAll('-', ' ').replaceAll('0', 'o').replaceAll('1', 'l')}\n`)).toEqual(key)
    }
  })

  it('pogrešno prepisan kod se odbija', async () => {
    const code = await keyToCode(newKey())
    const other = code[0] === '7' ? '8' : '7'
    for (const wrong of ['', 'abc', other + code.slice(1), code.slice(1), `${code}A`, code.replace(/^./, 'U')]) expect(await codeToKey(wrong)).toBeUndefined()
  })

  it('redak se otvara samo istim ključem i pod istom oznakom, a duljina ne odaje sadržaj', async () => {
    const vault = await openVault(newKey())
    const image = crypto.getRandomValues(new Uint8Array(5000)).buffer
    const row = await vault.seal('a', { text: 'čćđšž' }, image)
    const opened = await vault.open(row)
    expect(opened.head).toEqual({ text: 'čćđšž' })
    expect(new Uint8Array(opened.image!)).toEqual(new Uint8Array(image))
    await expect(vault.open({ ...row, id: 'b' })).rejects.toThrow()
    await expect((await openVault(newKey())).open(row)).rejects.toThrow()
    expect((await vault.seal('a', { score: 1 })).d.length).toBe((await vault.seal('a', { text: 'x'.repeat(300) })).d.length)
    expect(await vault.label('moods', [DAY])).not.toBe(await vault.label('steps', [DAY]))
  })
})

describe('uključivanje', () => {
  it('drugi uređaj dobije isti planer, a poslužitelj ništa čitljivo', async () => {
    const [a, b] = await pair()
    await a.planner.covers.put({ bookId: 'k', data: new TextEncoder().encode('TAJNASLIKA'.repeat(600)).buffer as ArrayBuffer, mime: 'image/jpeg', updatedAt: 1 })
    await a.planner.medicationPlans.put({ medicationId: 'm', from: DAY, state: 'active', kind: 'asNeeded', slots: [], start: DAY, updatedAt: 1 })
    await settle()
    expect(await dump(b)).toEqual(await dump(a))
    expect((await b.planner.covers.toArray())[0].data.byteLength).toBe(6000)
    const seen = [...server.values()].map((r) => r.id + r.i + new TextDecoder('latin1').decode(r.d)).join('')
    for (const word of ['Prva', 'TAJNASLIKA', 'tasks', 'Faks', DAY]) expect(seen).not.toContain(word)
  })

  it('iz postavki putuje samo ime, a stanje svakog mjesta zaseban je zapis', async () => {
    const [a, b] = await pair()
    await a.planner.settings.update('settings', { name: 'Probno', theme: 'tamna', lastBackupAt: 5, updatedAt: Date.now() })
    await a.planner.moneyPlaces.put({ id: 'account', baseCents: 500, updatedAt: Date.now() })
    await settle()
    expect(await b.planner.settings.get('settings')).toMatchObject({ name: 'Probno', theme: 'sustav' })
    expect(await b.planner.moneyPlaces.toArray()).toMatchObject([{ id: 'account', baseCents: 500 }])
    expect(await b.planner.settings.get('settings')).not.toHaveProperty('lastBackupAt')
    await b.planner.settings.update('settings', { name: undefined, updatedAt: Date.now() })
    await settle()
    expect(await a.planner.settings.get('settings')).toMatchObject({ theme: 'tamna', lastBackupAt: 5 })
    expect((await a.planner.settings.get('settings'))!.name).toBeUndefined()
  })

  it('krivi ključ ništa ne mijenja, a prvi uređaj ne može uključiti nad tuđim zapisima', async () => {
    await pair()
    const c = new Device('Laptop')
    await c.exchange()
    const before = [await dump(c), server.size]
    expect(await c.engine.unlock('abc')).toEqual({ ok: false, reason: 'typo' })
    expect(await c.engine.unlock(await keyToCode(newKey()))).toEqual({ ok: false, reason: 'wrong' })
    expect(await c.engine.start(newKey())).toBe('taken')
    await c.exchange()
    expect([await dump(c), server.size]).toEqual(before)
    expect(await c.engine.unlock(await keyToCode(key))).toMatchObject({ ok: true, records: 21 })
  })

  it('pun uređaj čuva dosadašnje stanje, a prekinuto preuzimanje ne mijenja ništa', async () => {
    await pair()
    const c = new Device('Laptop')
    expect(await c.engine.isPlannerEmpty()).toBe(true)
    await c.add('Vlastita', 'v')
    expect(await c.engine.isPlannerEmpty()).toBe(false)
    await c.exchange()
    const before = await dump(c)
    const abort = new AbortController()
    await expect(c.engine.adopt(key, () => abort.abort(), abort.signal)).rejects.toThrow()
    expect(await dump(c)).toEqual(before)
    expect(await c.engine.resume()).toBe(false)
    await c.engine.adopt(key)
    expect(await c.task('v')).toBeUndefined()
    expect((await c.planner.importBackup.get('importBackup'))!.data.tasks).toMatchObject([{ title: 'Vlastita' }])
    await settle()
    expect(server.size).toBe(23)
  })
})

describe('promjene', () => {
  it('izmjena, brisanje i vraćanje stižu na drugi uređaj', async () => {
    const [a, b] = await pair()
    await b.rename('Druga')
    await settle()
    expect((await a.task())!.title).toBe('Druga')
    const old = (await a.task())!
    await a.planner.tasks.delete('t')
    await settle()
    expect(await b.task()).toBeUndefined()
    await a.planner.tasks.put(old)
    await settle()
    expect(await b.task()).toEqual(old)
  })

  it('zapis primljen dok je nešto otvoreno čeka, a spremljena izmjena ne pregazi tuđu', async () => {
    const [a, b] = await pair()
    b.held = true
    pass(MINUTE)
    await a.rename('S iPada')
    await settle()
    expect((await b.task())!.title).toBe('Prva')
    pass(MINUTE)
    await b.rename('S iPhonea')
    await settle()
    b.held = false
    await settle()
    for (const d of [a, b]) {
      expect((await d.task())!.title).toBe('S iPhonea')
      expect(await d.cloud.conflicts.toArray()).toMatchObject([{ record: { title: 'S iPada' }, device: 'iPad' }])
    }
  })

  it('mnogo brisanja odjednom čeka potvrdu, a zapisi se mogu vratiti', async () => {
    const [a, b] = await pair()
    for (let i = 0; i < 30; i++) await a.add(`Obaveza ${i}`, `o${i}`)
    await settle()
    const before = await dump(b)
    await a.planner.tasks.clear()
    await settle()
    expect([a.engine.blocked, a.engine.missing]).toEqual(['deletions', 31])
    expect(await dump(b)).toEqual(before)
    await a.engine.restoreMissing()
    expect(a.engine.blocked).toBeUndefined()
    expect(await dump(a)).toEqual(before)
    await a.planner.tasks.clear()
    await settle()
    expect(a.engine.blocked).toBe('deletions')
    a.engine.allowDeletions()
    await settle()
    expect(await b.planner.tasks.count()).toBe(0)
  })

  it('zapis novije sheme zaustavlja sinkronizaciju dok se planer ne ažurira', async () => {
    const [a, b] = await pair()
    await a.engine.stop()
    const newer = new SyncEngine(a.planner, a.cloud, { device: 'iPad', schema: 99 })
    await a.rename('Iz novije verzije')
    await newer.resume()
    await a.exchange()
    await newer.stop()
    await b.exchange()
    b.ready = false
    await b.add('Lokalna', 'l')
    await b.engine.round()
    b.ready = true
    await settle(b)
    // Dok čeka ažuriranje, nema ničeg što bi se pokušavalo poslati uvijek iznova.
    expect(b.engine.waiting).toBe(0)
    expect(b.engine.blocked).toBe('update')
    expect((await b.task())!.title).toBe('Prva')
    expect(server.size).toBe(23)
  })

  it('novi ključ na poslužitelju zaustavlja uređaj sa starim, a tuđi redak ne smeta', async () => {
    const [a, b] = await pair()
    server.set('strano', { id: 'strano', i: 'AAAAAAAAAAAAAAAA', d: new Uint8Array(528) })
    await a.rename('Uz strani redak')
    await settle()
    expect((await b.task())!.title).toBe('Uz strani redak')
    server.clear()
    await b.cloud.z.clear()
    await b.rename('Samo ovdje')
    await b.engine.round()
    expect(b.engine.blocked).toBe('key')
    expect(await b.cloud.z.count()).toBe(0)
    expect((await b.task())!.title).toBe('Samo ovdje')
  })
})

describe('skupno slanje', () => {
  /** Oznake redaka koje je uređaj upisao za slanje, redom. */
  function watchRows({ cloud }: Device) {
    const rows: { id: string; bytes: number }[] = []
    cloud.z.hook('creating', (_, row) => { rows.push({ id: row.id, bytes: row.d.length }) })
    cloud.z.hook('updating', (changes, _, row) => { rows.push({ id: row.id, bytes: (changes as { d: Uint8Array }).d.length }) })
    return rows
  }
  /** Pomiče tajmere i čeka da završi krug koji su pokrenuli. */
  async function advance(d: Device, ms: number) {
    await vi.advanceTimersByTimeAsync(ms)
    await d.engine.round(false)
  }
  const useTimers = () => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] })
  afterEach(() => { vi.useRealTimers() })

  it('šalje se 3 sekunde nakon zadnje promjene, i to samo zadnje stanje', async () => {
    useTimers()
    const [a] = await pair()
    await advance(a, SEND_DELAY)
    const rows = watchRows(a)
    for (const title of ['P', 'Pr', 'Prv']) {
      await a.rename(title)
      await advance(a, SEND_DELAY - 500)
      expect(rows).toHaveLength(0)
    }
    await advance(a, 500)
    expect(rows).toHaveLength(1)
    await advance(a, SEND_LIMIT)
    expect(rows).toHaveLength(1)
  })

  it('uz neprekidne promjene šalje se najkasnije 15 sekundi nakon prve', async () => {
    useTimers()
    const [a] = await pair()
    await advance(a, SEND_DELAY)
    const rows = watchRows(a)
    for (let s = 0; s < SEND_LIMIT / 1000; s++) {
      expect(rows).toHaveLength(0)
      await a.rename(`Naslov ${s}`)
      await advance(a, 1000)
    }
    expect(rows).toHaveLength(1)
  })

  it('sadržaj koji se nije promijenio ili je vraćen ne šalje se', async () => {
    const [a] = await pair()
    const rows = watchRows(a)
    pass(MINUTE)
    await a.rename('Prva')
    await a.engine.round()
    await a.rename('Druga')
    await a.rename('Prva')
    await a.engine.round()
    expect(rows).toHaveLength(0)
  })

  it('bez mreže sve čeka u planeru, a poslije ode samo zadnje stanje', async () => {
    const [a, b] = await pair()
    const rows = watchRows(a)
    a.ready = false
    for (const title of ['Jedan', 'Dva', 'Tri']) {
      await a.rename(title)
      await a.engine.round()
    }
    expect([rows.length, a.engine.waiting]).toEqual([0, 1])
    // Zatvaranje i ponovno otvaranje ne gubi ono što čeka.
    await a.engine.stop()
    a.engine = new SyncEngine(a.planner, a.cloud, { device: a.name })
    await a.engine.resume()
    expect([rows.length, a.engine.waiting]).toEqual([1, 0])
    await settle()
    expect((await b.task())!.title).toBe('Tri')
  })

  it.each([
    ['books', 'covers', 'bookId', { status: 'read', coverShade: 1, quotes: [] }],
    ['wishes', 'wishImages', 'wishId', { kind: 'travel', shade: 1 }],
    ['watched', 'posters', 'watchedId', { kind: 'film', shade: 1 }],
  ])('%s: slika ide samo kad je dodana ili zamijenjena', async (table, images, field, extra) => {
    const [a] = await pair()
    const rows = watchRows(a)
    const image = (fill: number) => ({ [field]: 'x', data: new Uint8Array(200_000).fill(fill).buffer, mime: 'image/jpeg', updatedAt: Date.now() })
    await a.planner.table(table).put({ id: 'x', title: 'Naslov', ...extra, createdAt: 1, updatedAt: 1 })
    await a.planner.table(images).put(image(1))
    await a.engine.round()
    const sent = () => rows.splice(0).map((r) => r.bytes > 200_000).sort()
    expect(sent()).toEqual([false, true])
    await a.planner.table(table).update('x', { title: 'Novi naslov', updatedAt: 2 })
    // Ista slika ponovno spremljena uz tekst.
    pass(MINUTE)
    await a.planner.table(images).put(image(1))
    await a.engine.round()
    expect(sent()).toEqual([false])
    await a.planner.table(images).put(image(2))
    await a.engine.round()
    expect(sent()).toEqual([true])
  })
})

describe('isti zapis promijenjen na oba uređaja', () => {
  it.each([[0, 1], [1, 0]])('vrijedi kasnija, a ranija je sačuvana na oba (redoslijed %i, %i)', async (...order) => {
    const pairOf = await pair()
    pass(MINUTE)
    await pairOf[0].rename('Ranija')
    pass(MINUTE)
    await pairOf[1].rename('Kasnija')
    await settle(...order.map((i) => pairOf[i]))
    for (const d of pairOf) {
      expect((await d.task())!.title).toBe('Kasnija')
      expect(await d.cloud.conflicts.toArray()).toMatchObject([{ table: 'tasks', key: ['t'], record: { title: 'Ranija' }, device: 'iPad' }])
      expect(d.conflicts).toHaveLength(1)
    }
  })

  it.each([[0, 1], [1, 0]])('nakon riješenog sukoba sljedeća izmjena nije nov sukob (redoslijed %i, %i)', async (...order) => {
    const pairOf = await pair()
    await pairOf[0].rename('Ranija')
    pass(MINUTE)
    await pairOf[1].rename('Kasnija')
    await settle(...order.map((i) => pairOf[i]))
    for (const [i, d] of [...pairOf, ...pairOf].entries()) {
      pass(MINUTE)
      await d.rename(`Izmjena ${i}`)
      await settle()
      for (const other of pairOf) {
        expect((await other.task())!.title).toBe(`Izmjena ${i}`)
        expect(await other.cloud.conflicts.count()).toBe(1)
      }
    }
  })

  it('ista izmjena na oba uređaja nije sukob', async () => {
    const [a, b] = await pair()
    await a.rename('Ista')
    pass(MINUTE)
    await b.rename('Ista')
    await settle()
    await b.rename('Sljedeća')
    await settle()
    expect((await a.task())!.title).toBe('Sljedeća')
    for (const d of [a, b]) expect(await d.cloud.conflicts.count()).toBe(0)
  })

  it('izmjena je jača od brisanja', async () => {
    const [a, b] = await pair()
    await b.rename('Izmijenjena')
    pass(MINUTE)
    await a.planner.tasks.delete('t')
    await settle()
    for (const d of [a, b]) {
      expect((await d.task())!.title).toBe('Izmijenjena')
      expect(await d.cloud.conflicts.count()).toBe(0)
    }
  })

  it('vraćanje vrijedi na oba, sadašnja ostaje sačuvana, a "Zadrži" je miče s oba', async () => {
    const [a, b] = await pair()
    await a.rename('Ranija')
    pass(MINUTE)
    await b.rename('Kasnija')
    await settle()
    const [saved] = await b.cloud.conflicts.toArray()
    expect(await b.engine.currentOf(saved)).toMatchObject({ record: { title: 'Kasnija' }, device: 'iPhone' })
    expect(await a.engine.currentOf(saved)).toMatchObject({ record: { title: 'Kasnija' }, device: 'iPhone' })
    pass(MINUTE)
    expect(await b.engine.restore(saved.id)).toBe(true)
    await settle()
    for (const d of [a, b]) {
      expect((await d.task())!.title).toBe('Ranija')
      expect(await d.cloud.conflicts.toArray()).toMatchObject([{ record: { title: 'Kasnija' }, device: 'iPhone' }])
    }
    await a.engine.dismiss((await a.cloud.conflicts.toArray())[0].id)
    await settle()
    for (const d of [a, b]) expect(await d.cloud.conflicts.count()).toBe(0)
  })

  it('sačuvana verzija nestaje nakon 30 dana', async () => {
    const [a, b] = await pair()
    await a.rename('Ranija')
    pass(MINUTE)
    await b.rename('Kasnija')
    await settle()
    pass(KEEP_MS - MINUTE)
    await settle()
    expect(await a.cloud.conflicts.count()).toBe(1)
    pass(2 * MINUTE)
    await settle()
    for (const d of [a, b]) expect(await d.cloud.conflicts.count()).toBe(0)
  })

  it('sačuvana verzija ne vraća se u obrisanu kategoriju', async () => {
    const [a, b] = await pair()
    await a.planner.categories.put({ id: 'c', name: 'Kratka', shade: 1, icon: 'star', order: 9, isTraining: false, updatedAt: 1 })
    await a.rename('Osnova')
    await a.planner.tasks.update('t', { categoryId: 'c' })
    await settle()
    await a.rename('Ranija')
    pass(MINUTE)
    const [other] = (await b.planner.categories.toArray()).filter((c) => c.id !== 'c')
    await b.planner.tasks.update('t', { title: 'Kasnija', categoryId: other.id, updatedAt: Date.now() })
    await settle()
    await b.planner.categories.delete('c')
    await settle()
    const [saved] = await b.cloud.conflicts.toArray()
    expect(await b.engine.restore(saved.id)).toBe(false)
    expect(await b.cloud.conflicts.count()).toBe(1)
    expect((await b.task())!.title).toBe('Kasnija')
  })
})

describe('veze među zapisima', () => {
  it('obrisana kategorija vraća se ako joj je na drugom uređaju nešto dodano', async () => {
    const [a, b] = await pair()
    await a.planner.categories.put({ id: 'c', name: 'Nova', shade: 1, icon: 'star', order: 9, isTraining: false, updatedAt: 1 })
    await settle()
    await b.add('U njoj', 'n', { categoryId: 'c' })
    await a.planner.categories.delete('c')
    await settle()
    for (const d of [a, b]) {
      expect((await d.planner.categories.get('c'))!.name).toBe('Nova')
      expect((await d.task('n'))!.categoryId).toBe('c')
    }
  })

  it.each([
    ['books', { id: 'x', title: 'K', status: 'read', coverShade: 1, quotes: [], createdAt: 1 }, 'bookPages', { id: 'y', bookId: 'x', date: DAY, pages: 1, createdAt: 1 }],
    ['debts', { id: 'x', direction: 'owe', person: 'O', amountCents: 5, date: DAY, createdAt: 1 }, 'repayments', { id: 'y', debtId: 'x', amountCents: 1, date: DAY, createdAt: 1 }],
    ['medications', { id: 'x', name: 'L', createdAt: 1 }, 'medicationPlans', { medicationId: 'x', from: DAY, state: 'active', kind: 'asNeeded', slots: [], start: DAY }],
    ['wishes', { id: 'x', kind: 'thing', title: 'Ž', shade: 1, createdAt: 1 }, 'wishImages', { wishId: 'x', data: new Uint8Array(9).buffer, mime: 'image/jpeg' }],
  ])('%s: cijelo brisanje prolazi, a s novim zapisom na drugom uređaju ostaje', async (parent, record, child, own) => {
    const [a, b] = await pair()
    await a.planner.table(parent).put({ ...record, updatedAt: 1 })
    await a.planner.table(child).put({ ...own, updatedAt: 1 })
    await settle()
    await a.planner.table(parent).clear()
    await a.planner.table(child).clear()
    await settle()
    expect([await b.planner.table(parent).count(), await b.planner.table(child).count()]).toEqual([0, 0])

    await a.planner.table(parent).put({ ...record, updatedAt: 1 })
    await settle()
    await a.planner.table(parent).clear()
    await b.planner.table(child).put({ ...own, updatedAt: 1 })
    await settle()
    for (const d of [a, b]) expect([await d.planner.table(parent).count(), await d.planner.table(child).count()]).toEqual([1, 1])
  })

  it('isti planirani trening potvrđen na oba uređaja ostaje jedan', async () => {
    const [a, b] = await pair()
    const workout = { date: DAY, type: 'Pilates', durationMin: 45, intensity: 2 as const, eventId: 'e', occurrenceDate: DAY, createdAt: 1, updatedAt: 1 }
    await a.planner.workouts.put({ ...workout, id: 'a', note: 'uz rijeku' })
    await b.planner.workouts.put({ ...workout, id: 'b', updatedAt: 2 })
    // Treninzi bez događaja i s drugim danom nisu isti.
    await b.planner.workouts.bulkPut([{ ...workout, id: 'c', eventId: undefined }, { ...workout, id: 'd', occurrenceDate: '2027-03-21' }])
    await settle()
    for (const d of [a, b]) expect((await d.planner.workouts.toArray()).map((w) => w.id)).toEqual(['a', 'c', 'd'])
  })
})

describe('novac bez mreže na oba uređaja', () => {
  const total = async ({ planner }: Device) => balancesOf({
    places: await planner.moneyPlaces.toArray(), entries: await planner.moneyEntries.toArray(), transfers: await planner.moneyTransfers.toArray(),
    debts: await planner.debts.toArray(), repayments: await planner.repayments.toArray(),
  }, DAY)
  const stamp = { date: DAY, createdAt: 1, updatedAt: 1 }

  it('trošak, prihod, premještanje i povrat s oba uređaja ispravno se zbroje', async () => {
    const [a, b] = await pair()
    await a.planner.moneyPlaces.bulkPut([{ id: 'account', baseCents: 100_000, updatedAt: 1 }, { id: 'wallet', baseCents: 1000, updatedAt: 1 }])
    await a.planner.debts.put({ id: 'd', direction: 'owe', person: 'O', amountCents: 900, ...stamp })
    await settle()
    for (const [i, { planner }] of [a, b].entries()) {
      await planner.moneyEntries.put({ id: `e${i}`, kind: i ? 'income' : 'expense', amountCents: 333 + i, categoryId: 'k', ...stamp })
      await planner.moneyTransfers.put({ id: `t${i}`, from: 'account', to: 'wallet', amountCents: 2000, ...stamp })
      await planner.repayments.put({ id: `r${i}`, debtId: 'd', amountCents: 450, place: 'wallet', ...stamp })
    }
    await settle()
    for (const d of [a, b]) {
      expect(await total(d)).toEqual({ account: 100_000 - 333 + 334 - 4000, wallet: 1000 + 4000 - 900 })
      expect(await d.cloud.conflicts.count()).toBe(0)
    }
  })
})

describe('stanje računa s uređaja koji još nije ažuriran', () => {
  /** Postavke kakve šalje shema 8, sa stanjem računa u sebi. */
  async function old(from: Device, accountBaseCents: number | undefined, name = 'Probno') {
    const vault = await openVault(key)
    const id = await vault.label('settings', ['settings'])
    const link = await from.cloud.links.get(id)
    const record = { id: 'settings', name, ...(accountBaseCents !== undefined && { accountBaseCents }), updatedAt: Date.now() }
    server.set(id, await vault.seal(id, { t: 'settings', k: ['settings'], r: record, v: { ...link!.v, staro: 1 }, at: Date.now(), u: 'staro', n: 'iPhone', s: 8 }))
  }
  /** Uređaj koji je na shemu 9 prešao sa stanjem 800. */
  async function upgraded() {
    const [a] = await pair()
    await a.planner.settings.update('settings', { name: 'Probno', accountBaseCents: 800 })
    await a.planner.moneyPlaces.put({ id: 'account', baseCents: 800, updatedAt: 1 })
    await settle(a)
    return a
  }
  const base = async (d: Device) => (await d.planner.moneyPlaces.get('account'))?.baseCents
  const receive = async (d: Device) => { await d.exchange(); await d.engine.round() }

  it('promijenjeno ondje vrijedi i ovdje, bez sukoba, i s njim stiže novo ime', async () => {
    const a = await upgraded()
    await old(a, 900, 'Novo')
    await receive(a)
    expect([await base(a), (await a.planner.settings.get('settings'))!.name, await a.cloud.conflicts.count()]).toEqual([900, 'Novo', 0])
    await old(a, undefined)
    await receive(a)
    expect(await base(a)).toBeUndefined()
  })

  it('nepromijenjeno ne vraća ovdašnju izmjenu', async () => {
    const a = await upgraded()
    await a.planner.moneyPlaces.update('account', { baseCents: 700 })
    pass(MINUTE)
    await old(a, 800, 'Novo')
    await receive(a)
    expect([await base(a), await a.cloud.conflicts.count()]).toEqual([700, 0])
  })

  it.each([['ranija', 0], ['kasnija', 2 * MINUTE]])('promijenjeno na oba: %s izmjena ondje, a druga ostaje sačuvana', async (which, later) => {
    const a = await upgraded()
    pass(MINUTE)
    await a.planner.moneyPlaces.update('account', { baseCents: 700, updatedAt: Date.now() })
    pass(later - MINUTE)
    await old(a, 900)
    await receive(a)
    const [mine, theirs] = which === 'ranija' ? [700, 900] : [900, 700]
    expect(await base(a)).toBe(mine)
    const [saved] = await a.cloud.conflicts.toArray()
    expect(saved).toMatchObject({ table: 'moneyPlaces', record: { baseCents: theirs } })
    await a.engine.restore(saved.id)
    expect(await base(a)).toBe(theirs)
  })

  it.each([[false, 0, 1], [false, 1, 0], [true, 0, 1], [true, 1, 0]])('izmjena prije ažuriranja jača je od starog stanja, bez sukoba (poslana: %s, redoslijed %i, %i)', async (sent, ...order) => {
    const devices = await pair()
    const vault = await openVault(key)
    const id = await vault.label('settings', ['settings'])
    // Oba su na shemi 8 uskladila stanje 800; drugi ga je zatim promijenio, a prvi kasnije samo temu.
    for (const [i, d] of devices.entries()) {
      await d.engine.stop()
      const hash = await (d.engine as unknown as { hash: (r: object) => Promise<string> }).hash({ id: 'settings', accountBaseCents: 800, updatedAt: 1 })
      await d.cloud.links.update(id, { hash })
      const [baseCents, updatedAt] = i ? [900, Date.now()] : [800, Date.now() + MINUTE]
      await d.planner.settings.update('settings', { accountBaseCents: baseCents, updatedAt })
      await d.planner.moneyPlaces.put({ id: 'account', baseCents, updatedAt })
    }
    if (sent) {
      // Drugi je novo stanje poslao još sa shemom 8.
      const { planner, cloud, engine } = devices[1]
      await planner.settings.update('settings', { name: 'Probno' })
      await old(devices[1], 900)
      const row = server.get(id)!
      const { head } = await vault.open(row) as unknown as { head: { v: Record<string, number>; at: number } }
      const hash = await (engine as unknown as { hash: (r: object) => Promise<string> }).hash({ id: 'settings', name: 'Probno', accountBaseCents: 900, updatedAt: 1 })
      await cloud.z.put(row)
      await cloud.links.update(id, { hash, v: head.v, at: head.at, i: row.i })
    }
    pass(2 * MINUTE)
    for (const i of order) {
      await devices[i].exchange()
      devices[i].engine = new SyncEngine(devices[i].planner, devices[i].cloud, { device: devices[i].name })
      await devices[i].engine.resume()
      await devices[i].exchange()
    }
    await settle()
    for (const d of devices) expect([await base(d), await d.cloud.conflicts.count()]).toEqual([900, 0])
  })

  it('novi uređaj preuzima ga i kad prvi još nije ažuriran', async () => {
    const [a] = await pair()
    await old(a, 900)
    const c = new Device('iPhone')
    await c.exchange()
    await c.engine.adopt(key)
    expect([await base(c), (await c.planner.settings.get('settings'))!.name]).toEqual([900, 'Probno'])
    await settle(c)
    expect(await base(c)).toBe(900)
  })

  it('uklonjeno ne oživi na novom uređaju iz starih postavki', async () => {
    const a = await upgraded()
    await old(a, 900)
    await receive(a)
    await a.planner.moneyPlaces.delete('account')
    await settle(a)
    const c = new Device('iPhone')
    await c.exchange()
    await c.engine.adopt(key)
    expect(await base(c)).toBeUndefined()
  })
})

describe('usporedba riječima', () => {
  const conflict = (table: Conflict['table'], record: object) => ({ table, record } as Conflict)
  const names = new Map([['c', 'Faks'], ['k', 'Starac i more']])

  it('poruka se slaže s vrstom zapisa', () => {
    expect(conflictMessage([conflict('dayNotes', {})])).toBe('Bilješka je promijenjena na oba uređaja')
    expect(conflictMessage([conflict('events', {})])).toBe('Događaj je promijenjen na oba uređaja')
    expect(conflictMessage([conflict('goals', {})])).toBe('Dnevni ciljevi su promijenjeni na oba uređaja')
    expect(conflictMessage([conflict('tasks', {}), conflict('tasks', {})])).toBe('Više zapisa promijenjeno je na oba uređaja')
  })

  it('zapis se prepoznaje po naslovu, povezanom zapisu ili danu', () => {
    expect(subject(conflict('tasks', { title: 'Ispit', categoryId: 'c', date: DAY }), names)).toBe('Obaveza „Ispit”')
    expect(subject(conflict('covers', { bookId: 'k' }), names)).toBe('Naslovnica „Starac i more”')
    expect(subject(conflict('moneyEntries', { categoryId: 'c', date: DAY }), names)).toBe('Unos u Novcu, 14. ožujka 2027.')
    expect(subject(conflict('moneyPlaces', { id: 'wallet' }), names)).toBe('Stanje novca „Novčanik”')
    expect(subject(conflict('debts', { person: 'Lana', date: DAY }), names)).toBe('Dug „Lana”')
  })

  it('pokazuju se samo polja koja se razlikuju, čitljivo', () => {
    const a = { id: 't', title: 'Isto', categoryId: 'c', note: 'x', updatedAt: 1 }
    expect(differences('tasks', a, { ...a, categoryId: 'nema', note: undefined, date: DAY, updatedAt: 2 }, names)).toEqual([
      { label: 'Kategorija', current: 'Faks', saved: 'obrisano' },
      { label: 'Dan', current: undefined, saved: '14. ožujka 2027.' },
      { label: 'Bilješka', current: 'x', saved: undefined },
    ])
  })
})

describe('pogrešan sat', () => {
  it('redovna izmjena vrijedi i kad joj sat kasni, bez lažnog sukoba', async () => {
    const [a, b] = await pair()
    await a.rename('Prva izmjena')
    await settle()
    const real = Date.now()
    vi.mocked(Date.now).mockReturnValue(real - 3 * 864e5)
    await b.rename('Druga izmjena')
    vi.mocked(Date.now).mockReturnValue(real)
    await settle()
    for (const d of [a, b]) {
      expect((await d.task())!.title).toBe('Druga izmjena')
      expect(await d.cloud.conflicts.count()).toBe(0)
    }
  })

  it('zapis iz budućnosti javlja da se satovi ne slažu, dok se ne isprave', async () => {
    const [a, b] = await pair()
    await b.planner.tasks.update('t', { title: 'Sutra', updatedAt: Date.now() + 864e5 })
    await settle()
    expect([a.engine.clockOff, b.engine.clockOff]).toEqual([true, false])
    await b.rename('Danas')
    await settle()
    expect(a.engine.clockOff).toBe(false)
  })
})
