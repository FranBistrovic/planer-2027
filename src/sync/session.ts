import Dexie from 'dexie'
import dexieCloud, { type DexieCloudTable, type DXCUserInteraction } from 'dexie-cloud-addon'
import type { PlannerDb } from '../data/db'
import { flushNotes } from '../data/notes'
import type { Timestamp } from '../data/types'
import { SYNC_STORES, SyncEngine, type Conflict, type SyncDb } from './engine'

/**
 * Oblak ima svoju bazu, odvojenu od planera: odjava u Dexie Cloudu prazni sve
 * tablice baze u kojoj je dodatak. Brisanjem ove baze planer ostaje netaknut.
 */
const CLOUD_DB = 'planer-sink'

type CloudDb = SyncDb & { z: DexieCloudTable }

export type Connection = 'ok' | 'sending' | 'offline' | 'error' | 'license' | 'signin'

export interface SessionView {
  connection: Connection
  email?: string
  lastSyncAt?: Timestamp
  /** Zapisi u oblaku i koliko ih još čeka slanje. */
  total: number
  pending: number
  conflicts: Conflict[]
}

/** Traži kod iz e-maila; `wrong` kad prethodni nije prihvaćen. */
export type AskCode = (wrong: boolean) => Promise<string>

interface Hooks {
  device: string
  held: () => boolean
  onView: (view: SessionView) => void
  onConflicts: (conflicts: Conflict[]) => void
}

/** Ostatak ranijeg uključivanja koje nije dovršeno ne smije se pomiješati s novim. */
export const clearLeftovers = () => Dexie.delete(CLOUD_DB)

export class Session {
  readonly engine: SyncEngine
  private readonly cloud: CloudDb
  private readonly subscriptions: { unsubscribe: () => void }[] = []
  private signingIn = false
  private wantsLogin = false
  private refreshing: Promise<void> | undefined
  private again = false
  private closed = false

  constructor(planner: PlannerDb, url: string, private hooks: Hooks) {
    this.cloud = new Dexie(CLOUD_DB, { addons: [dexieCloud] }) as CloudDb
    this.cloud.version(1).stores(SYNC_STORES)
    this.cloud.cloud.configure({
      databaseUrl: url, requireAuth: false, customLoginGui: true, nameSuffix: false, unsyncedTables: ['links', 'conflicts', 'state'],
    })
    this.engine = new SyncEngine(planner, this.cloud, {
      device: hooks.device, held: hooks.held, onConflicts: hooks.onConflicts, onChange: () => this.refresh(),
      // Dodatak šalje svaki upis zasebno, i kad se odnosi na isti zapis. Zato novi ne dobiva dok nije poslao prethodne.
      ready: async () => navigator.onLine && !(await this.pendingCount()),
    })
    const { cloud } = this.cloud
    this.subscriptions.push(
      cloud.syncState.subscribe(() => this.refresh()),
      cloud.events.syncComplete.subscribe(() => { void this.synced() }),
      cloud.userInteraction.subscribe((request) => {
        // Dodatak ponekad sam zatraži prijavu. Tada čeka da je korisnica otvori.
        if (this.signingIn || !request) return
        this.wantsLogin = true
        this.refresh()
      }),
    )
    // iPad aplikaciju u pozadini uskoro zaustavi, pa se zadnja izmjena šalje odmah.
    const send = () => { flushNotes().then(() => this.engine.round()).catch(console.error) }
    const flush = () => { if (document.visibilityState === 'hidden') send() }
    const online = () => {
      this.refresh()
      if (navigator.onLine) send()
    }
    document.addEventListener('visibilitychange', flush)
    window.addEventListener('online', online)
    window.addEventListener('offline', online)
    this.subscriptions.push({
      unsubscribe: () => {
        document.removeEventListener('visibilitychange', flush)
        window.removeEventListener('online', online)
        window.removeEventListener('offline', online)
      },
    })
  }

  /** Prijava e-mailom i jednokratnim kodom, bez napuštanja planera. */
  async signIn(email: string, askCode: AskCode): Promise<void> {
    const { cloud } = this.cloud
    this.signingIn = true
    let asked = false
    const answer = (request: DXCUserInteraction | undefined) => {
      if (request?.type === 'otp') {
        askCode(asked).then((otp) => request.onSubmit({ otp }), () => request.onCancel())
        asked = true
      } else if (request?.type === 'message-alert') {
        request.onSubmit({})
      } else request?.onCancel()
    }
    const subscription = cloud.userInteraction.subscribe(answer)
    try {
      await this.cloud.open()
      await cloud.login({ email, grant_type: 'otp' })
      if (!cloud.currentUser.value.isLoggedIn) throw new Error('Prijava nije uspjela')
      await this.cloud.state.put({ k: 'account', email })
      this.wantsLogin = false
    } finally {
      subscription.unsubscribe()
      this.signingIn = false
      this.refresh()
    }
  }

  /** Dohvaća stanje s poslužitelja. Vraća broj redaka. Bez veze baca grešku. */
  async pull(): Promise<number> {
    await this.cloud.cloud.sync({ purpose: 'pull', wait: true })
    return this.cloud.z.count()
  }

  /** Novi početak bez starog ključa: briše sve s poslužitelja. */
  async wipe(): Promise<void> {
    await this.pull()
    await this.cloud.z.clear()
    await this.cloud.cloud.sync({ purpose: 'push', wait: true })
    if (await this.pull() || await this.pendingCount()) throw new Error('Oblak nije ispražnjen')
  }

  /** Zatvara i briše samo bazu oblaka, zajedno s ključem. */
  async remove(): Promise<void> {
    this.closed = true
    this.subscriptions.forEach((s) => s.unsubscribe())
    await this.engine.stop()
    await this.cloud.delete()
  }

  /** Planer je isključen na drugoj kartici. */
  async close(): Promise<void> {
    this.closed = true
    this.subscriptions.forEach((s) => s.unsubscribe())
    await this.engine.stop()
    this.cloud.close()
  }

  /** Različiti zapisi u redu za slanje. */
  private async pendingCount(): Promise<number> {
    const waiting = await this.cloud.table<{ keys?: string[] }>('$z_mutations').toArray()
    return new Set(waiting.flatMap((m) => m.keys ?? [])).size
  }

  private async synced() {
    if (this.closed || await this.pendingCount()) return
    await this.cloud.state.put({ k: 'last', at: Date.now() })
    this.refresh()
  }

  private connection(pending: number): Connection {
    const { syncState, currentUser } = this.cloud.cloud
    const { phase, status, license } = syncState.value
    if (license && license !== 'ok') return 'license'
    if (this.wantsLogin || (!this.signingIn && !currentUser.value.isLoggedIn)) return 'signin'
    if (!navigator.onLine || phase === 'offline' || status === 'offline') return 'offline'
    if (phase === 'error' || status === 'error') return 'error'
    return pending ? 'sending' : 'ok'
  }

  /** Više zahtjeva odjednom daje jedan prikaz, uvijek sa zadnjim stanjem. */
  refresh(): void {
    if (this.refreshing) { this.again = true; return }
    this.refreshing = this.read().catch((error) => { if (!this.closed) console.error(error) }).finally(() => {
      this.refreshing = undefined
      if (this.again) { this.again = false; this.refresh() }
    })
  }

  private async read() {
    if (this.closed || !this.cloud.isOpen()) return
    const [account, last, conflicts, total, pending] = await Promise.all([
      this.cloud.state.get('account'), this.cloud.state.get('last'), this.cloud.conflicts.toArray(), this.cloud.z.count(), this.pendingCount(),
    ])
    if (this.closed) return
    // Red za slanje je prazan, pa planer može predati ono što je dotad čekalo.
    if (this.engine.waiting && !pending && navigator.onLine) this.engine.round().catch(console.error)
    const waiting = pending + this.engine.waiting
    this.hooks.onView({
      connection: this.connection(waiting),
      email: account?.email as string | undefined,
      lastSyncAt: last?.at as Timestamp | undefined,
      conflicts: conflicts.sort((a, b) => a.since - b.since),
      total: total + this.engine.waiting, pending: waiting,
    })
  }
}
