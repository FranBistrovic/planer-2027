import { diffDays, type DateStr } from './dates'

/** Šifrirani zapis iz public/nebo.json. Ključ nije nigdje u kodu. */
export interface Sealed { iterations: number; salt: string; iv: string; data: string }
export interface Opened { share: string; messages: string[] }

/** Dodiri koji pale zvjezdice i stanka nakon koje se broji ispočetka. */
export const TAPS = 5
export const TAP_PAUSE = 5000

const bytes = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0))

/** Velika i mala slova i razmaci na rubovima nisu važni. */
export const normalize = (word: string) => word.trim().normalize('NFC').toLowerCase()

/** Ključ iz upisane riječi, za pamćenje na uređaju. */
export async function keyFrom(word: string, { salt, iterations }: Sealed): Promise<string> {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(normalize(word)), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes(salt), iterations }, base, 256)
  return btoa(String.fromCharCode(...new Uint8Array(bits)))
}

/** Dešifrirani sadržaj ili `undefined` ako ključ ne odgovara. */
export async function unseal(key: string, { iv, data }: Sealed): Promise<Opened | undefined> {
  try {
    const aes = await crypto.subtle.importKey('raw', bytes(key), 'AES-GCM', false, ['decrypt'])
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(iv) }, aes, bytes(data))
    return JSON.parse(new TextDecoder().decode(plain)) as Opened
  } catch {
    return undefined
  }
}

export interface Shown { day?: DateStr; index?: number }

/** Nova poruka jednom dnevno, redom, pa se nijedna ne ponavlja dok se ne prikažu sve. */
export function nextMessage({ day, index }: Shown, today: DateStr, count: number): { index: number; again: boolean } {
  if (day === today && index !== undefined) return { index: index % count, again: true }
  return { index: index === undefined ? 0 : (index + 1) % count, again: false }
}

/** Rečenica uz pozdrav: tri dana nakon prvog otvaranja, od 19 sati, dok se iznenađenje ne nađe. */
export const isHintDue = (first: DateStr | undefined, today: DateStr, hour: number) =>
  !!first && diffDays(first, today) >= 3 && hour >= 19
