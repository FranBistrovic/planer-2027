import Dexie, { type Table, type UpdateSpec } from 'dexie'
import { replaceWith } from '../data/backup'
import { BACKUP_TABLES, BACKUP_VERSION, keyFields, type TableData } from '../data/backupFormat'
import type { PlannerDb } from '../data/db'
import { accountPlace } from '../data/defaults'
import type { MoneyPlace, Settings, Timestamp, Workout } from '../data/types'
import { codeToKey, digest, digestText, keyToCode, openVault, type SealedRow, type Vault } from './crypto'

/**
 * Sinkronizacija planera kroz jednu tablicu šifriranih zapisa. Postojeći upisi o njoj
 * ne znaju ništa: nakon svake promjene tablica se uspoređuje sa zadnjim poznatim
 * stanjem (`links`), pa se ne može propustiti nijedan način upisa.
 */

type TableName = (typeof BACKUP_TABLES)[number]
export type RecordKey = string[]
/** Zapis planera; slika je odvojena, jer se šifrira kao bajtovi. */
export type Plain = Record<string, unknown> & { updatedAt: Timestamp }
/** Broj izmjena po uređaju. Iz njega se vidi koja je izmjena nastala nakon koje, bez obzira na sat. */
type Versions = Record<string, number>

interface Head {
  /** Osim tablica planera i `CHECK` i `CONFLICT`, vidi `isRecord`. */
  t: TableName
  k: RecordKey
  /** `null` je obrisan zapis. */
  r: Plain | null
  v: Versions
  at: Timestamp
  /** Oznaka i naziv uređaja. */
  u: string
  n: string
  /** Verzija sheme. */
  s: number
}

/** Verzija koja je izgubila kad je isti zapis promijenjen na oba uređaja. */
export interface Conflict {
  id: string
  table: TableName
  key: RecordKey
  record: Plain
  image?: ArrayBuffer
  at: Timestamp
  device: string
  since: Timestamp
}

/** Zadnje poznato stanje zapisa. `hash` je prazan za obrisan, a `null` kad zapis treba ponovno poslati. */
interface Link {
  id: string
  t: string
  k: RecordKey
  hash: string | null
  v: Versions
  at: Timestamp
  device: string
  i: string
}

export interface SyncDb extends Dexie {
  /** Jedina tablica koja ide na poslužitelj. */
  z: Table<SealedRow, string>
  links: Table<Link, string>
  conflicts: Table<Conflict, string>
  state: Table<{ k: string; [field: string]: unknown }, string>
}

export const SYNC_STORES = { z: 'id, i', links: 'id, t', conflicts: 'id', state: 'k' }

const CHECK = '#'
const CONFLICT = '#sukob'
export const KEEP_MS = 30 * 864e5
/** Toliko se satovi uređaja smiju razlikovati prije upozorenja. */
const CLOCK_MS = 5 * 60_000
/** Stanje računa koje nakon prijelaza na shemu 9 nije mijenjano nosi vrijeme u sekundama, pa je manje od svakog u milisekundama. */
const MIGRATED_BEFORE = 1e11
const RECEIVE_DELAY = 50
const HELD_DELAY = 1000
/** Promjene se šalju skupno: toliko nakon zadnje, a najkasnije toliko nakon prve. */
export const SEND_DELAY = 3000
export const SEND_LIMIT = 15_000

/** Iz postavki putuje samo ime; ostalo pripada uređaju. */
const SHARED_SETTINGS = ['name'] as const
/** Do ove sheme s postavkama je putovalo i stanje računa. Sada je to zaseban zapis u `moneyPlaces`. */
const ACCOUNT_IN_SETTINGS = 8

/** Zapisi koji bez nadređenoga nemaju smisla. */
const CHILDREN: Partial<Record<TableName, [table: TableName, field: string][]>> = {
  categories: [['tasks', 'categoryId'], ['events', 'categoryId']],
  moneyCategories: [['moneyEntries', 'categoryId'], ['repayments', 'categoryId']],
  debts: [['repayments', 'debtId']],
  books: [['bookPages', 'bookId'], ['covers', 'bookId']],
  medications: [['medicationPlans', 'medicationId'], ['medicationIntakes', 'medicationId']],
  wishes: [['wishImages', 'wishId']],
  watched: [['posters', 'watchedId']],
}

/** Isti sadržaj uvijek daje isti tekst, bez obzira na redoslijed polja. */
function ordered(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(ordered)
  if (!value || typeof value !== 'object') return value
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, ordered(v)]))
}

/** Pozitivno: `a` je nastala nakon `b`. NaN: nastale su neovisno. */
function compare(a: Versions, b: Versions): number {
  const differences = [...new Set([...Object.keys(a), ...Object.keys(b)])].map((u) => (a[u] ?? 0) - (b[u] ?? 0))
  const more = differences.some((d) => d > 0)
  const less = differences.some((d) => d < 0)
  return more && less ? NaN : more ? 1 : less ? -1 : 0
}

const join = (a: Versions, b: Versions): Versions =>
  Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map((u) => [u, Math.max(a[u] ?? 0, b[u] ?? 0)]))

/** Razlog zbog kojeg sinkronizacija čeka korisnicu. Lokalni rad se nastavlja. */
export type Blocked = 'update' | 'deletions' | 'key'

interface Options {
  /** Naziv ovog uređaja uz verzije zapisa. */
  device: string
  /** Dok vraća `true`, tuđe promjene čekaju: otvoren je obrazac, piše se ili se nudi "Poništi". */
  held?: () => boolean
  /** Dok vraća `false`, promjene čekaju u planeru, pa na poslužitelj ode samo njihovo zadnje stanje. */
  ready?: () => boolean | Promise<boolean>
  onChange?: () => void
  /** Zapisi promijenjeni na oba uređaja, otkriveni u ovom krugu. */
  onConflicts?: (conflicts: Conflict[]) => void
  schema?: number
}

export type Unlocked = { ok: true; key: Uint8Array<ArrayBuffer>; records: number } | { ok: false; reason: 'typo' | 'wrong' }

export class SyncEngine {
  blocked: Blocked | undefined
  /** Broj zapisa kojih ovdje više nema, dok se čeka potvrda. */
  missing = 0
  /** Promijenjeni zapisi koji čekaju mrežu. */
  waiting = 0
  private vault!: Vault
  private id = ''
  private running = false
  private allowed = false
  private ahead = 0
  private dirty = new Set<TableName>(BACKUP_TABLES)
  private found: Conflict[] = []
  private timer: ReturnType<typeof setTimeout> | undefined
  private queue: Promise<unknown> = Promise.resolve()
  private readonly schema: number

  constructor(private planner: PlannerDb, private cloud: SyncDb, private options: Options) {
    this.schema = options.schema ?? BACKUP_VERSION
  }

  /** Zadnji primljeni zapis dolazi iz budućnosti, pa se satovi ne slažu. */
  get clockOff() {
    return this.ahead > Date.now() + CLOCK_MS
  }

  // Uključivanje i isključivanje

  /** Nastavlja nakon ponovnog otvaranja. Vraća je li na ovom uređaju uključeno. */
  async resume(): Promise<boolean> {
    const device = await this.cloud.state.get('device')
    if (!device) return false
    await this.run(device.key as Uint8Array<ArrayBuffer>, device.id as string)
    return true
  }

  /** Prvi uređaj: poslužitelj je prazan, a planer se šalje pod novim ključem. */
  async start(key: Uint8Array<ArrayBuffer>): Promise<'started' | 'taken'> {
    if (await this.cloud.z.count()) return 'taken'
    const vault = await openVault(key)
    const device = { k: 'device', key, id: crypto.randomUUID().slice(0, 8) }
    const check = await vault.seal(await vault.label(CHECK, 'provjera'), { t: CHECK, s: this.schema })
    await this.cloud.transaction('rw', this.cloud.z, this.cloud.state, async () => {
      await this.cloud.z.put(check)
      await this.cloud.state.put(device)
    })
    await this.run(key, device.id)
    return 'started'
  }

  /** Provjerava ključ prije ijednog upisa ili slanja. */
  async unlock(code: string): Promise<Unlocked> {
    const key = await codeToKey(code)
    if (!key) return { ok: false, reason: 'typo' }
    const vault = await openVault(key)
    if (!(await this.cloud.z.get(await vault.label(CHECK, 'provjera')))) return { ok: false, reason: 'wrong' }
    let records = 0
    await this.eachRow(vault, ({ head }) => { if (this.isRecord(head) && head.r && head.t !== 'settings') records++ })
    return { ok: true, key, records }
  }

  /** Planer bez ijednog vlastitog unosa: samo netaknuti početni zapisi. */
  async isPlannerEmpty(): Promise<boolean> {
    const initial: string[] = ['categories', 'moneyCategories', 'goals']
    const others = BACKUP_TABLES.filter((t) => t !== 'settings' && !initial.includes(t))
    if ((await Promise.all(others.map((t) => this.planner.table(t).count()))).some(Boolean)) return false
    const settings = await this.planner.settings.get('settings')
    if (!settings || settings.name) return false
    const records: { updatedAt: Timestamp }[] = (await Promise.all(initial.map((t) => this.planner.table(t).toArray()))).flat()
    return records.every((r) => r.updatedAt === settings.firstUsedAt)
  }

  /**
   * Drugi uređaj: planer iz oblaka zamjenjuje ovdašnji. Prvo se sve otvori, zatim ga
   * mijenja jedna transakcija, a uključeno je tek na kraju. Prekid na bilo kojem
   * mjestu ostavlja ili stari ili novi planer, nikad pomiješan.
   */
  async adopt(key: Uint8Array<ArrayBuffer>, progress?: (done: number, all: number) => void, signal?: AbortSignal): Promise<void> {
    const vault = await openVault(key)
    const keepBefore = !(await this.isPlannerEmpty())
    const settings = await this.planner.settings.get('settings')
    const { name: _, accountBaseCents: __, ...own } = settings!
    let old: Head | undefined
    const data: TableData = Object.fromEntries(BACKUP_TABLES.map((t) => [t, []]))
    data.settings = [own]
    const links: Link[] = []
    const conflicts: Conflict[] = []
    await this.eachRow(vault, ({ row, head, image }) => {
      if (this.isRecord(head)) {
        if (head.t === 'settings' && head.s <= ACCOUNT_IN_SETTINGS) old = head
        if (head.t === 'settings') data.settings = [{ ...own, ...this.shared(head.r!), updatedAt: head.r!.updatedAt }]
        else if (head.r) data[head.t].push(image ? { ...head.r, data: image } : head.r)
        links.push({ id: row.id, t: head.t, k: head.k, hash: null, v: head.v, at: head.at, device: head.n, i: row.i })
      } else if (head.t as string === CONFLICT) {
        const conflict = head.r as unknown as Conflict | null
        if (conflict) conflicts.push({ ...conflict, id: row.id, image })
        links.push(this.conflictLink(row))
      }
    }, progress, signal)
    // Prvi uređaj još nije ažuriran, pa stanje računa stoji u postavkama. Novi zapis odavde ide i njemu. Uklonjeno se ne vraća.
    const base = old?.r?.accountBaseCents as number | undefined
    if (base !== undefined && !links.some((l) => l.t === 'moneyPlaces' && l.k[0] === 'account')) {
      data.settings = [{ ...data.settings[0], accountBaseCents: base }]
      data.moneyPlaces.push(...accountPlace(data.settings[0] as Settings))
    }
    const hashes = await Promise.all(links.map(async (link) => {
      if (link.t === CONFLICT) return ''
      const record = data[link.t].find((r) => JSON.stringify(keyOf(link.t as TableName, r)) === JSON.stringify(link.k))
      return record ? this.hash(...this.split(link.t as TableName, record as Plain)) : ''
    }))
    links.forEach((link, i) => { link.hash = hashes[i] })
    signal?.throwIfAborted()
    await replaceWith(data, keepBefore, this.planner)
    const device = { k: 'device', key, id: crypto.randomUUID().slice(0, 8) }
    await this.cloud.transaction('rw', this.cloud.links, this.cloud.conflicts, this.cloud.state, async () => {
      await this.cloud.links.bulkPut(links)
      await this.cloud.conflicts.bulkPut(conflicts)
      await this.cloud.state.put(device)
    })
    await this.run(key, device.id)
  }

  async code(): Promise<string> {
    const device = await this.cloud.state.get('device')
    return keyToCode(device!.key as Uint8Array<ArrayBuffer>)
  }

  /** Zaustavlja praćenje. Planer se ne dira. */
  async stop(): Promise<void> {
    this.running = false
    clearTimeout(this.timer)
    clearTimeout(this.sendTimer)
    Dexie.on.storagemutated.unsubscribe(this.changed)
    await this.locked(async () => {})
  }

  private async run(key: Uint8Array<ArrayBuffer>, id: string) {
    this.vault = await openVault(key)
    this.id = id
    await this.settleAccount()
    this.running = true
    Dexie.on('storagemutated', this.changed)
    await this.round()
  }

  /**
   * Nakon prijelaza na shemu 9 stanje računa nosi vrijeme zadnje promjene bilo koje postavke.
   * Ako je bilo već usklađeno, dobiva vrijeme tog usklađivanja u sekundama. Tako ne nadjača stvarnu
   * izmjenu s drugog uređaja, a između dva takva stanja i dalje vrijedi kasnije.
   */
  private async settleAccount() {
    const { settings, moneyPlaces } = this.planner
    const { links } = this.cloud
    const saved = await settings.get('settings')
    const sent = await links.get(await this.vault.label('settings', ['settings']))
    if (!saved || !sent || saved.accountBaseCents === undefined) return
    const now = { ...this.shared(saved as unknown as Plain), id: 'settings', updatedAt: 0 }
    if (sent.hash !== await this.hash({ ...now, accountBaseCents: saved.accountBaseCents })) return
    const place = await moneyPlaces.get('account')
    if (place?.baseCents === saved.accountBaseCents && !(await links.get(await this.vault.label('moneyPlaces', ['account'])))) {
      await moneyPlaces.update('account', { updatedAt: sent.at / 1000 })
    }
    // Bez stanja računa postavke su iste kao i prije, a ne ovdašnja izmjena.
    await links.update(sent.id, { hash: await this.hash(now) })
  }

  private changed = (parts: object) => {
    const planner = `idb://${this.planner.name}/`
    for (const part of Object.keys(parts)) {
      if (part.startsWith(planner)) {
        const table = part.slice(planner.length).split('/')[0] as TableName
        if (!BACKUP_TABLES.includes(table)) continue
        this.dirty.add(table)
        this.sendLater()
      } else if (part.startsWith(`idb://${this.cloud.name}/z/`)) this.soon(RECEIVE_DELAY)
    }
  }

  private sendTimer: ReturnType<typeof setTimeout> | undefined
  /** Prva promjena koja još nije poslana. */
  private firstChange: number | undefined
  private sendLater() {
    const now = performance.now()
    this.firstChange ??= now
    clearTimeout(this.sendTimer)
    this.sendTimer = setTimeout(() => { this.round().catch(console.error) }, Math.max(0, Math.min(SEND_DELAY, this.firstChange + SEND_LIMIT - now)))
  }

  /** Raniji zakazani krug ima prednost pred kasnijim. */
  private due = Infinity
  private soon(delay: number) {
    const due = Date.now() + delay
    if (this.due <= due) return
    clearTimeout(this.timer)
    this.due = due
    this.timer = setTimeout(() => { this.round(false).catch(console.error) }, delay)
  }

  /** Uvijek najviše jedan krug, i kad je planer otvoren na dva mjesta. */
  private locked<T>(work: () => Promise<T>): Promise<T> {
    if (globalThis.navigator?.locks) return navigator.locks.request(`${this.cloud.name}/${this.planner.name}`, work) as Promise<T>
    const next = this.queue.then(work, work)
    this.queue = next.catch(() => {})
    return next
  }

  /** Prima tuđe i odmah šalje svoje promjene. Uz `send: false` svoje čekaju skupno slanje. */
  round(send = true): Promise<void> {
    return this.locked(async () => {
      if (!this.running) return
      clearTimeout(this.timer)
      this.due = Infinity
      this.found = []
      // Čeka li se potvrda brisanja, zna tek sljedeće slanje.
      const deletions = !send && this.blocked === 'deletions'
      this.blocked = undefined
      if (send) {
        clearTimeout(this.sendTimer)
        this.firstChange = undefined
        this.waiting = 0
      }
      // Bez kontrolnog zapisa sadržaj u oblaku više nije pod ovim ključem.
      if (!(await this.cloud.z.get(await this.vault.label(CHECK, 'provjera')))) this.blocked = 'key'
      else {
        if (this.options.held?.()) this.soon(HELD_DELAY)
        else await this.receive()
        if (!this.blocked && send) await this.send()
        if (!this.blocked && deletions) this.blocked = 'deletions'
        if (!this.blocked) await this.expire()
      }
      if (this.found.length) this.options.onConflicts?.(this.found)
      this.options.onChange?.()
    })
  }

  // Primanje

  /** IV je pri svakom slanju nov, pa služi kao oznaka verzije. Čita se iz indeksa, bez samih zapisa i slika. */
  private async revisions() {
    const byIv = this.cloud.z.orderBy('i')
    const [ids, ivs] = await Promise.all([byIv.primaryKeys(), byIv.keys()])
    return new Map(ids.map((id, n) => [id, ivs[n] as string]))
  }

  private async receive() {
    const { z, links } = this.cloud
    const revisions = await this.cloud.transaction('r', z, () => this.revisions())
    const known = new Map((await links.toArray()).map((l) => [l.id, l]))
    const news: { row: SealedRow; head: Head; image?: ArrayBuffer }[] = []
    for (const [id, revision] of revisions) {
      if (known.get(id)?.i === revision) continue
      const row = await z.get(id)
      if (!row) continue
      const opened = await this.open(this.vault, row)
      if (opened && opened.head.t as string !== CHECK) news.push({ row, ...opened })
    }
    // Dok se planer ne ažurira, ništa se ne prima i ništa ne šalje, da se nova polja ne izgube.
    if (news.some(({ head }) => head.s > this.schema)) { this.blocked = 'update'; return }
    // Brisanja na kraju, a nadređeni nakon svojih zapisa: tek se tada vidi je li im još nešto ostalo.
    const order = ({ head }: { head: Head }) => (head.r ? 0 : head.t in CHILDREN ? 2 : 1)
    news.sort((a, b) => order(a) - order(b))
    for (const item of news) {
      if (item.head.t === 'settings' && item.head.r && item.head.s <= ACCOUNT_IN_SETTINGS) await this.receiveOldAccount(item.head)
      if (this.isRecord(item.head)) await this.receiveRecord(item.row, item.head, item.image, known.get(item.row.id))
      else await this.receiveConflict(item.row, item.head, item.image)
    }
    if (news.some(({ head }) => head.t === 'workouts')) await this.mergeWorkouts()
  }

  /**
   * Stanje računa s uređaja koji je u trenutku slanja imao shemu 8. Je li se ondje
   * promijenilo, vidi se prema vrijednosti pri prijelazu, koja je ostala u postavkama.
   */
  private async receiveOldAccount(head: Head) {
    const { accountBaseCents: base, ...rest } = head.r as Plain & { accountBaseCents?: number }
    head.r = rest as Plain
    const { settings, moneyPlaces } = this.planner
    const lost = await this.planner.transaction('rw', settings, moneyPlaces, async () => {
      const known = (await settings.get('settings'))?.accountBaseCents
      if (known === base) return undefined
      await settings.update('settings', { accountBaseCents: base })
      const place = await moneyPlaces.get('account')
      if (place?.baseCents === base) return undefined
      const theirs: MoneyPlace | undefined = base === undefined ? undefined : { id: 'account', baseCents: base, updatedAt: head.at }
      // Bez vlastite izmjene nakon ažuriranja vrijedi tuđa; inače izmjena je jača od uklanjanja, a zatim vrijedi kasnija.
      const changed = place?.baseCents !== known
      const accept = !changed || (!!theirs && (!place || theirs.updatedAt > place.updatedAt))
      if (accept) await (theirs ? moneyPlaces.put(theirs) : moneyPlaces.delete('account'))
      if (!changed) return undefined
      return accept ? place && { place, device: this.options.device } : theirs && { place: theirs, device: head.n }
    })
    if (!lost) return
    await this.keep({
      table: 'moneyPlaces', key: ['account'], record: lost.place as unknown as Plain, at: lost.place.updatedAt, device: lost.device, since: Date.now(),
    }, { ...head.v, stanje: 1 })
  }

  private async receiveRecord(row: SealedRow, head: Head, image: ArrayBuffer | undefined, link: Link | undefined) {
    const { t, k, r, v, at } = head
    if (head.u !== this.id) this.ahead = at
    const [local, localImage] = await this.local(t, k)
    const [hash, theirs] = await Promise.all([this.hash(local, localImage), this.hash(r ?? undefined, image)])
    const waiting = hash !== (link?.hash ?? '')
    const ours = waiting ? { ...link?.v, [this.id]: (link?.v[this.id] ?? 0) + 1 } : link?.v ?? {}
    const oursAt = waiting ? local?.updatedAt ?? Date.now() : link?.at ?? 0
    const relation = compare(ours, v)
    // Isti se sadržaj ne šalje ponovno, ma čija verzija bila novija.
    let accept = hash === theirs || !(relation > 0)
    if (Number.isNaN(relation)) {
      if (hash !== theirs) {
        // Izmjena je jača od brisanja, zatim vrijedi kasnija, a kod istog vremena odlučuje oznaka uređaja.
        accept = !local !== !r ? !!r : at !== oursAt ? at > oursAt : head.u > this.id
        const lost = accept
          ? { record: local, image: localImage, at: oursAt, device: waiting ? this.options.device : link!.device }
          : { record: r ?? undefined, image, at, device: head.n }
        const { record } = lost
        const migrated = t === 'moneyPlaces' && lost.at < MIGRATED_BEFORE
        if (record && !migrated) await this.keep({ ...lost, record, table: t, key: k, since: Date.now() }, accept ? ours : v)
      }
    }
    // Drugi je uređaj obrisao nadređeni zapis, a ovdje mu je u međuvremenu nešto dodano.
    if (accept && !r && local && await this.hasChildren(t, k[0])) accept = false
    if (accept && hash !== theirs && !(await this.replace(head, image, local, localImage))) return this.soon(0)
    if (!accept) {
      this.dirty.add(t)
      this.sendLater()
    }
    // Prihvaćena verzija donosi i svoj brojač. Zbroj obaju znao bi samo ovaj uređaj, pa bi sljedeća tuđa izmjena izgledala neovisno.
    const versions = accept ? v : join(ours, v)
    await this.cloud.links.put({ id: row.id, t, k, hash: accept ? theirs : null, v: versions, at: accept ? at : oursAt, device: accept ? head.n : this.options.device, i: row.i })
  }

  /** Upisuje samo ako korisnica zapis u međuvremenu nije promijenila. */
  private replace(head: Head, image: ArrayBuffer | undefined, before: Plain | undefined, imageBefore: ArrayBuffer | undefined) {
    return this.planner.transaction('rw', this.planner.table(head.t), async () => {
      const [now, imageNow] = await this.local(head.t, head.k)
      if (JSON.stringify(ordered(now)) !== JSON.stringify(ordered(before)) || imageNow?.byteLength !== imageBefore?.byteLength) return false
      await this.write(head, image)
      return true
    })
  }

  private async hasChildren(table: TableName, id: string) {
    for (const [child, field] of CHILDREN[table] ?? []) {
      if (await this.planner.table(child).where(field).equals(id).count()) return true
    }
    return false
  }

  /** Isti planirani trening potvrđen na oba uređaja ostaje jedan. Oba uređaja biraju isti. */
  private async mergeWorkouts() {
    await this.planner.transaction('rw', this.planner.workouts, async () => {
      const groups = new Map<string, Workout[]>()
      for (const w of await this.planner.workouts.toArray()) {
        if (w.eventId) groups.set(`${w.eventId} ${w.occurrenceDate}`, [...(groups.get(`${w.eventId} ${w.occurrenceDate}`) ?? []), w])
      }
      const extra = [...groups.values()].flatMap((same) =>
        // Onaj s bilješkom ima prednost, zatim kasniji.
        same.sort((a, b) => Number(!!b.note) - Number(!!a.note) || b.updatedAt - a.updatedAt || (a.id < b.id ? -1 : 1)).slice(1))
      await this.planner.workouts.bulkDelete(extra.map((w) => w.id))
    })
  }

  // Slanje

  private async send() {
    const tables = [...this.dirty]
    if (!tables.length) return
    this.dirty.clear()
    try {
      const current = await this.planner.transaction('r', tables.map((t) => this.planner.table(t)), () =>
        Promise.all(tables.map(async (t) => [t, await this.planner.table(t).toArray() as Plain[]] as const)))
      const links = new Map((await this.cloud.links.where('t').anyOf(tables).toArray()).map((l) => [JSON.stringify([l.t, l.k]), l]))
      const changes: { t: TableName; k: RecordKey; r: Plain | null; image?: ArrayBuffer; hash: string; link?: Link; at: Timestamp }[] = []
      const seen = new Set<string>()
      for (const [t, records] of current) {
        for (const whole of records) {
          const k = keyOf(t, whole)
          const name = JSON.stringify([t, k])
          seen.add(name)
          const [r, image] = this.split(t, whole)
          const link = links.get(name)
          const hash = await this.hash(r, image)
          if (link?.hash !== hash) changes.push({ t, k, r, image, hash, link, at: r.updatedAt })
        }
      }
      const deleted = [...links].filter(([name, l]) => l.hash !== '' && !seen.has(name)).map(([, l]) => l)
      // Ispražnjena baza izgleda kao mnogo brisanja. To se ne šalje bez pitanja.
      if (!this.allowed && deleted.length >= 10 && deleted.length > (await this.cloud.links.count()) / 5) {
        this.blocked = 'deletions'
        this.missing = deleted.length
        tables.forEach((t) => this.dirty.add(t))
        return
      }
      for (const link of deleted) changes.push({ t: link.t as TableName, k: link.k, r: null, hash: '', link, at: Date.now() })
      if (!changes.length) {
        this.allowed = false
        return
      }
      if (this.options.ready && !(await this.options.ready())) {
        this.waiting = changes.length
        tables.forEach((t) => this.dirty.add(t))
        return
      }
      this.allowed = false
      const { device } = this.options
      const outgoing = await Promise.all(changes.map(async ({ t, k, r, image, hash, link, at }) => {
        const id = link?.id ?? await this.vault.label(t, k)
        const v = { ...link?.v, [this.id]: (link?.v[this.id] ?? 0) + 1 }
        const row = await this.vault.seal(id, { t, k, r, v, at, u: this.id, n: device, s: this.schema } satisfies Head, image)
        return { row, was: link?.i, link: { id, t, k, hash, v, at, device, i: row.i } satisfies Link }
      }))
      await this.cloud.transaction('rw', this.cloud.z, this.cloud.links, async () => {
        const current = await this.revisions()
        // Ako je u međuvremenu stigla tuđa verzija, prvo treba primiti nju.
        const ready = outgoing.filter(({ was, row }) => current.get(row.id) === was)
        await this.cloud.z.bulkPut(ready.map(({ row }) => row))
        await this.cloud.links.bulkPut(ready.map(({ link }) => link))
        for (const { link } of outgoing.filter((o) => !ready.includes(o))) this.dirty.add(link.t)
      })
      if (this.dirty.size) this.sendLater()
    } catch (error) {
      tables.forEach((t) => this.dirty.add(t))
      this.sendLater()
      throw error
    }
  }

  /** Brisanja su namjerna: vrijede i na drugom uređaju. */
  allowDeletions() {
    this.allowed = true
    this.missing = 0
    if (this.running) this.round().catch(console.error)
  }

  /** Zapise kojih ovdje više nema vraća iz oblaka. */
  restoreMissing(): Promise<void> {
    return this.locked(async () => {
      for (const link of await this.cloud.links.toArray()) {
        if (!link.hash || link.t === CONFLICT || (await this.local(link.t as TableName, link.k))[0]) continue
        const row = await this.cloud.z.get(link.id)
        const opened = row && await this.open(this.vault, row)
        if (opened?.head.r) await this.write(opened.head, opened.image)
      }
      this.missing = 0
    }).then(() => this.round())
  }

  // Sačuvane verzije putuju šifrirane kao i sve ostalo, pa ih vide oba uređaja

  private conflictLink = (row: SealedRow): Link => ({ id: row.id, t: CONFLICT, k: [row.id], hash: '', v: {}, at: 0, device: '', i: row.i })

  private sealConflict(id: string, conflict: Omit<Conflict, 'id' | 'image'> | null, image?: ArrayBuffer) {
    return this.vault.seal(id, { t: CONFLICT, k: [id], r: conflict, s: this.schema }, image)
  }

  private async keep({ image, ...conflict }: Omit<Conflict, 'id'>, versions: Versions) {
    const { z, links, conflicts } = this.cloud
    // Oba uređaja za istu verziju dobiju istu oznaku, pa nema dva ista zapisa.
    const id = await this.vault.label(CONFLICT, [conflict.table, conflict.key, ordered(versions)])
    if (await z.get(id)) return
    const row = await this.sealConflict(id, conflict, image)
    const kept = { ...conflict, id, image }
    await this.cloud.transaction('rw', z, links, conflicts, async () => {
      await z.put(row)
      await conflicts.put(kept)
      await links.put(this.conflictLink(row))
    })
    this.found.push(kept)
  }

  private async receiveConflict(row: SealedRow, head: Head, image: ArrayBuffer | undefined) {
    const conflict = head.r as unknown as Conflict | null
    if (conflict) {
      const kept = { ...conflict, id: row.id, image }
      await this.cloud.conflicts.put(kept)
      this.found.push(kept)
    } else await this.cloud.conflicts.delete(row.id)
    await this.cloud.links.put(this.conflictLink(row))
  }

  /** "Zadrži sadašnju": sačuvana verzija nestaje s oba uređaja. */
  async dismiss(id: string): Promise<void> {
    const { z, links, conflicts } = this.cloud
    const row = await this.sealConflict(id, null)
    await this.cloud.transaction('rw', z, links, conflicts, async () => {
      await z.put(row)
      await conflicts.delete(id)
      await links.put(this.conflictLink(row))
    })
    this.options.onChange?.()
  }

  /** Zapis kakav sada vrijedi, uz uređaj i vrijeme zadnje izmjene. */
  async currentOf({ table, key, record: saved }: Conflict): Promise<{ record?: Plain; image?: ArrayBuffer; at: Timestamp; device: string }> {
    const [record, image] = await this.local(table, key)
    const link = await this.cloud.links.get(await this.vault.label(table, key))
    const mine = !link || link.hash !== await this.hash(record, image)
    // Verzija postavki sačuvana prije sheme 9 ima u sebi i stanje računa.
    const place = saved.accountBaseCents !== undefined && await this.planner.moneyPlaces.get('account')
    if (record && place) record.accountBaseCents = place.baseCents
    return { record, image, at: mine ? record?.updatedAt ?? Date.now() : link.at, device: mine ? this.options.device : link.device }
  }

  /** "Vrati sačuvanu": sadašnja ostaje sačuvana umjesto nje. Vraća `false` ako zapis više nema kamo pripadati. */
  restore(id: string): Promise<boolean> {
    return this.locked(async () => {
      const saved = await this.cloud.conflicts.get(id)
      if (!saved) return true
      const { table, key, record, image } = saved
      if (!(await this.hasParent(table, record))) return false
      const now = Date.now()
      const current = await this.currentOf(saved)
      if (current.record) {
        await this.keep({ table, key, record: current.record, image: current.image, at: current.at, device: current.device, since: now }, { [this.id]: now })
        // Ovo nije nov sukob, nego vlastiti izbor.
        this.found = []
      }
      await this.planner.transaction('rw', [this.planner.table(table), this.planner.moneyPlaces], () => this.write({ t: table, k: key, r: { ...record, updatedAt: now } }, image))
      await this.dismiss(id)
      return true
    })
  }

  private async hasParent(table: TableName, record: Plain) {
    for (const [parent, children] of Object.entries(CHILDREN)) {
      const field = children.find(([t]) => t === table)?.[1]
      if (field && record[field] !== undefined && !(await this.planner.table(parent).get(record[field] as string))) return false
    }
    return true
  }

  private async expire() {
    const old = await this.cloud.conflicts.filter((c) => c.since < Date.now() - KEEP_MS).primaryKeys()
    for (const id of old) await this.dismiss(id)
  }

  // Zajedničko

  private isRecord = (head: Head): boolean => (BACKUP_TABLES as string[]).includes(head.t)

  /** Redak pod nekim ranijim ključem se preskače: nije naš, a ne smije zaustaviti ostale. */
  private async open(vault: Vault, row: SealedRow): Promise<{ head: Head; image?: ArrayBuffer } | undefined> {
    try {
      return await vault.open(row) as { head: Head; image?: ArrayBuffer }
    } catch {
      return undefined
    }
  }

  private async eachRow(
    vault: Vault, visit: (item: { row: SealedRow; head: Head; image?: ArrayBuffer }) => void,
    progress?: (done: number, all: number) => void, signal?: AbortSignal,
  ) {
    const ids = await this.cloud.z.toCollection().primaryKeys()
    for (const [n, id] of ids.entries()) {
      signal?.throwIfAborted()
      const row = await this.cloud.z.get(id)
      const opened = row && await this.open(vault, row)
      if (opened?.head.s && opened.head.s > this.schema) throw new NewerSchemaError()
      if (row && opened) visit({ row, ...opened })
      progress?.(n + 1, ids.length)
    }
  }

  private shared = (record: Plain) => Object.fromEntries(SHARED_SETTINGS.filter((f) => record[f] !== undefined).map((f) => [f, record[f]]))

  /** Ono što od zapisa putuje, sa slikom odvojeno. */
  private split(table: TableName, record: Plain): [Plain, ArrayBuffer?] {
    if (table === 'settings') return [{ id: 'settings', ...this.shared(record), updatedAt: record.updatedAt }]
    const { data, ...rest } = record
    return data instanceof ArrayBuffer ? [rest as Plain, data] : [record]
  }

  private async local(table: TableName, key: RecordKey): Promise<[Plain?, ArrayBuffer?]> {
    const record = await this.planner.table(table).get(key.length > 1 ? key : key[0]) as Plain | undefined
    return record ? this.split(table, record) : []
  }

  private async write({ t, k, r }: Pick<Head, 't' | 'k' | 'r'>, image?: ArrayBuffer) {
    const table = this.planner.table(t)
    if (!r) return table.delete(k.length > 1 ? k : k[0])
    if (t !== 'settings') return table.put(image ? { ...r, data: image } : r)
    // Samo zajednička polja; polje kojeg u zapisu nema ondje je uklonjeno.
    if (r.accountBaseCents !== undefined) await this.planner.moneyPlaces.put({ id: 'account', baseCents: r.accountBaseCents as number, updatedAt: r.updatedAt })
    const changes = Object.fromEntries(SHARED_SETTINGS.map((f) => [f, r[f]]))
    return this.planner.settings.update('settings', { ...changes, updatedAt: r.updatedAt } as UpdateSpec<Settings>)
  }

  /** `updatedAt` ne ulazi: isti sadržaj spremljen ponovno nije izmjena. */
  private async hash(record?: Plain, image?: ArrayBuffer): Promise<string> {
    if (!record) return ''
    const { updatedAt: _, ...rest } = record
    return digestText(JSON.stringify(ordered(rest)) + (image ? await digest(image) : ''))
  }
}

export class NewerSchemaError extends Error {}

const keyOf = (table: TableName, record: object): RecordKey => keyFields(table).map((f) => (record as Record<string, string>)[f])
