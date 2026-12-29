import { createServer, type IncomingMessage } from 'node:http'
import { builtInTypeDefs, TypesonSimplified, undefinedTypeDef } from 'dexie-cloud-common'
import { WebSocketServer, type WebSocket } from 'ws'

/**
 * Zamjena za Dexie Cloud u testovima: `node e2e/cloud.ts <port>`. Svaki e-mail ima svoj
 * oblak, pa testovi ne smetaju jedan drugome. Pamti sve primljeno, da se može provjeriti
 * da u tome nema ničeg čitljivog: `GET /inspect/<e-mail>`. Prihvaća samo kod 123456.
 */
// Kao i dodatak, poznaje prazna polja. Inače bi se u shemi vraćala kao objekti.
const TSON = TypesonSimplified(undefinedTypeDef, builtInTypeDefs)
type Row = Record<string, unknown>
interface Mutation { type: string; keys: string[]; values?: Row[]; changeSpecs?: Row[] }
interface Socket { ws: WebSocket; ready?: { rev: string; realmSetHash: string } }
interface Cloud {
  /** `value` je prazan za obrisan redak. */
  rows: Map<string, { value?: Row; rev: number }>
  blobs: Map<string, Buffer>
  rev: number
  sockets: Set<Socket>
  received: Buffer[]
  /** Upisi po zahtjevu i broj poslanih slika. */
  pushes: number[]
  blobWrites: number
}

const clouds = new Map<string, Cloud>()
function cloudOf(email: string): Cloud {
  if (!clouds.has(email)) clouds.set(email, { rows: new Map(), blobs: new Map(), rev: 0, sockets: new Set(), received: [], pushes: [], blobWrites: 0 })
  return clouds.get(email)!
}
const revision = (n: number) => String(n).padStart(12, '0')
const emailOf = (token: string | null | undefined) => (token?.startsWith('pristup:') ? token.slice(8) : undefined)

function changesSince({ rows }: Cloud, rev: number, except = new Set<string>()) {
  const changed = [...rows].filter(([key, row]) => row.rev > rev && !except.has(key))
  const present = changed.filter(([, r]) => r.value)
  const gone = changed.filter(([, r]) => !r.value)
  const muts = [
    ...(present.length ? [{ type: 'upsert', keys: present.map(([k]) => k), values: present.map(([, r]) => r.value) }] : []),
    ...(gone.length ? [{ type: 'delete', keys: gone.map(([k]) => k) }] : []),
  ]
  return muts.length ? [{ table: 'z', muts }] : []
}

function notify(cloud: Cloud, socket: Socket) {
  const { ws, ready } = socket
  if (!ready || Number(ready.rev) >= cloud.rev) return
  socket.ready = undefined
  ws.send(TSON.stringify({ type: 'changes', baseRev: ready.rev, realmSetHash: ready.realmSetHash, newRev: revision(cloud.rev), changes: changesSince(cloud, Number(ready.rev)) }))
}

/** Vraća promijenjene oznake. Kao i pravi poslužitelj, zadnji upis retka vrijedi. */
function apply(cloud: Cloud, changes: { table: string; muts: Mutation[] }[]): Set<string> {
  const mine = new Set<string>()
  const rev = cloud.rev + 1
  let writes = 0
  for (const { table, muts } of changes) {
    for (const { type, keys, values, changeSpecs } of muts) {
      if (table !== 'z' || !['insert', 'upsert', 'update', 'delete'].includes(type)) throw new Error(`Neočekivano: ${table} ${type}`)
      keys.forEach((key, n) => {
        const value = type === 'delete' ? undefined : type === 'update' ? { ...cloud.rows.get(key)?.value, ...changeSpecs![n] } : values![n]
        cloud.rows.set(key, { value, rev })
        mine.add(key)
        writes++
      })
    }
  }
  if (writes) {
    cloud.rev = rev
    cloud.pushes.push(writes)
  }
  return mine
}

async function bodyOf(request: IncomingMessage) {
  const chunks: Buffer[] = []
  for await (const chunk of request) chunks.push(chunk as Buffer)
  return Buffer.concat(chunks)
}

const server = createServer(async (request, response) => {
  const body = await bodyOf(request)
  const path = decodeURIComponent(new URL(request.url!, 'http://x').pathname)
  const send = (status: number, content: string | Buffer = '', type = 'application/json') => {
    response.writeHead(status, {
      'content-type': type, 'access-control-allow-origin': request.headers.origin ?? '*', 'access-control-allow-credentials': 'true', 'access-control-allow-headers': request.headers['access-control-request-headers'] ?? '*',
      'access-control-allow-methods': 'GET, POST, PUT',
    }).end(content)
  }
  if (request.method === 'OPTIONS' || path === '/') return send(200)
  if (path.startsWith('/inspect/')) {
    const { rows, pushes, blobWrites, received } = cloudOf(path.slice(9))
    return send(200, JSON.stringify({ rows: [...rows.values()].filter((r) => r.value).length, pushes, blobWrites, received: Buffer.concat(received).toString('latin1') }))
  }
  if (path === '/db/auth-providers') return send(200, JSON.stringify({ providers: [], otpEnabled: true }))
  if (path === '/db/token') {
    const { grant_type, otp, otp_id, email, refresh_token } = JSON.parse(body.toString())
    if (grant_type === 'otp' && !otp) return send(200, JSON.stringify({ type: 'otp-sent', otp_id: email }))
    if (grant_type === 'otp' && otp !== '123456') return send(401, 'Krivi kod', 'text/plain')
    const user = otp_id ?? refresh_token?.slice(8)
    // Sat u testovima ide ispred pravog, pa prijava vrijedi dugo.
    return send(200, JSON.stringify({
      type: 'tokens', claims: { sub: user, email: user, license: 'ok' }, accessToken: `pristup:${user}`, accessTokenExpiration: Date.UTC(2099, 0), refreshToken: `osvjezi:${user}`, refreshTokenExpiration: null, userType: 'prod',
    }))
  }
  const email = emailOf(request.headers.authorization?.replace('Bearer ', ''))
  if (path.startsWith('/db/blob/') && email) {
    const cloud = cloudOf(email)
    const id = path.slice(9)
    if (request.method === 'PUT') {
      cloud.received.push(body)
      cloud.blobs.set(`1:${id}`, body)
      cloud.blobWrites++
      return send(200, JSON.stringify({ ref: `1:${id}` }))
    }
    const blob = cloud.blobs.get(id)
    return blob ? send(200, blob, 'application/octet-stream') : send(404)
  }
  if (path === '/db/sync') {
    const { schema, lastPull, changes } = TSON.parse(body.toString())
    const answer = (extra: object) => send(200, TSON.stringify({
      serverRevision: revision(0), dbId: 'proba', realms: [], inviteRealms: [], schema, changes: [], rejections: [], yMessages: [], ...extra,
    }))
    if (!email) return answer({})
    const cloud = cloudOf(email)
    cloud.received.push(body)
    const mine = apply(cloud, changes)
    answer({ serverRevision: revision(cloud.rev), realms: [email], changes: changesSince(cloud, Number(lastPull?.serverRevision ?? 0), mine) })
    if (mine.size) cloud.sockets.forEach((socket) => notify(cloud, socket))
    return
  }
  send(404)
})

new WebSocketServer({ server }).on('connection', (ws, request) => {
  const email = emailOf(new URL(request.url!, 'http://x').searchParams.get('token'))
  const cloud = email ? cloudOf(email) : undefined
  const socket: Socket = { ws }
  cloud?.sockets.add(socket)
  ws.on('close', () => cloud?.sockets.delete(socket))
  ws.on('message', (data) => {
    const message = TSON.parse(String(data))
    if (message.type === 'ping') ws.send('{"type":"pong"}')
    if (message.type === 'ready' && cloud) {
      socket.ready = message
      notify(cloud, socket)
    }
  })
})
server.listen(Number(process.argv[2]))
