/** Šifriranje sinkronizacije, samo Web Cryptom: HKDF izvodi ključ za oznake (HMAC) i ključ za sadržaj (AES-GCM). */
const encoder = new TextEncoder()
const decoder = new TextDecoder()

/** Bajtovi uvijek iz vlastitog ArrayBuffera, kakve Web Crypto i traži. */
type Bytes = Uint8Array<ArrayBuffer>

const toText = (bytes: Uint8Array) =>
  btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join('')).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
const fromText = (text: string): Bytes =>
  Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0))

const sha256 = async (data: BufferSource) => new Uint8Array(await crypto.subtle.digest('SHA-256', data))
export const digest = async (data: BufferSource) => toText(await sha256(data))
export const digestText = (text: string) => digest(encoder.encode(text))

/** Crockfordova abeceda: bez I, L, O i U, koji se pri prepisivanju zamijene. */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
const KEY_BYTES = 32
const CHECK_BYTES = 3
/** 35 bajtova po 5 bitova. */
const CODE_LENGTH = 56

export const newKey = (): Bytes => crypto.getRandomValues(new Uint8Array(KEY_BYTES))

const checksum = async (key: Bytes) => (await sha256(key)).slice(0, CHECK_BYTES)

/** Mijenja širinu skupine bitova: 8 u 5 za ispis, 5 u 8 za čitanje. */
function regroup(values: Iterable<number>, from: number, to: number): number[] {
  const result: number[] = []
  let bits = 0
  let count = 0
  for (const value of values) {
    bits = (bits << from) | value
    count += from
    while (count >= to) {
      count -= to
      result.push(bits >> count)
      bits &= (1 << count) - 1
    }
  }
  return result
}

/** Ključ kao 14 skupina po 4 znaka, sa zbrojem za provjeru. */
export async function keyToCode(key: Bytes): Promise<string> {
  const code = regroup([...key, ...(await checksum(key))], 8, 5).map((v) => ALPHABET[v]).join('')
  return code.match(/.{4}/g)!.join('-')
}

/** `undefined` ako je kod pogrešno prepisan. */
export async function codeToKey(code: string): Promise<Bytes | undefined> {
  const clean = code.toUpperCase().replace(/[^0-9A-Z]/g, '').replaceAll('O', '0').replace(/[IL]/g, '1')
  const values = [...clean].map((c) => ALPHABET.indexOf(c))
  if (values.length !== CODE_LENGTH || values.includes(-1)) return undefined
  const bytes = Uint8Array.from(regroup(values, 5, 8))
  const key = bytes.slice(0, KEY_BYTES)
  const check = await checksum(key)
  return check.every((b, i) => b === bytes[KEY_BYTES + i]) ? key : undefined
}

/** Redak kakav vidi poslužitelj: oznaka, IV i šifrirani sadržaj. */
export interface SealedRow {
  id: string
  i: string
  d: Uint8Array
}

/** Veličina se zaokružuje, da duljina ne odaje sadržaj. Od 4 KB naviše sadržaj ide u pohranu za slike. */
const SIZES = [512, 1024, 2048, 4000]
const IMAGE_STEP = 16_384
const paddedSize = (n: number) => SIZES.find((s) => n <= s) ?? Math.ceil(n / IMAGE_STEP) * IMAGE_STEP

export interface Vault {
  /** Oznaka zapisa: ista na svim uređajima s istim ključem, a poslužitelju ne govori ništa. */
  label: (table: string, key: unknown) => Promise<string>
  seal: (id: string, head: object, image?: ArrayBuffer) => Promise<SealedRow>
  /** Baca grešku ako redak nije šifriran ovim ključem ili je premješten pod drugu oznaku. */
  open: (row: SealedRow) => Promise<{ head: unknown; image?: ArrayBuffer }>
}

export async function openVault(key: Bytes): Promise<Vault> {
  const main = await crypto.subtle.importKey('raw', key, 'HKDF', false, ['deriveKey'])
  const derive = (info: string, algorithm: HmacKeyGenParams | AesKeyGenParams, usages: KeyUsage[]) =>
    crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: encoder.encode(info) }, main, algorithm, false, usages)
  const labels = await derive('planer-sink/1/oznaka', { name: 'HMAC', hash: 'SHA-256', length: 256 }, ['sign'])
  const contents = await derive('planer-sink/1/sadrzaj', { name: 'AES-GCM', length: 256 }, ['encrypt', 'decrypt'])
  const bound = (id: string) => encoder.encode(`planer-sink/1/${id}`)

  return {
    label: async (table, recordKey) =>
      toText(new Uint8Array(await crypto.subtle.sign('HMAC', labels, encoder.encode(JSON.stringify([table, recordKey]))))),

    async seal(id, head, image) {
      const text = encoder.encode(JSON.stringify(head))
      const extra = image ? new Uint8Array(image) : new Uint8Array()
      const plain = new Uint8Array(paddedSize(8 + text.length + extra.length))
      const lengths = new DataView(plain.buffer)
      lengths.setUint32(0, text.length)
      lengths.setUint32(4, extra.length)
      plain.set(text, 8)
      plain.set(extra, 8 + text.length)
      const iv = crypto.getRandomValues(new Uint8Array(12))
      const sealed = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: bound(id) }, contents, plain)
      return { id, i: toText(iv), d: new Uint8Array(sealed) }
    },

    async open({ id, i, d }) {
      const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromText(i), additionalData: bound(id) }, contents, d as Bytes)
      const lengths = new DataView(plain)
      const [text, extra] = [lengths.getUint32(0), lengths.getUint32(4)]
      return {
        head: JSON.parse(decoder.decode(new Uint8Array(plain, 8, text))),
        image: extra ? plain.slice(8 + text, 8 + text + extra) : undefined,
      }
    },
  }
}
