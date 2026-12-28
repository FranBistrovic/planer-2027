import type { Opened, Sealed } from '../src/domain/skyHeart'

export const WORD = 'Probna'
export const FAKE: Opened = { share: 'Probni tekst za slanje', messages: ['Prva izmišljena poruka.', 'Druga izmišljena poruka.', 'Treća izmišljena poruka.'] }

/** Šifrira izmišljene poruke, s malo ponavljanja da testovi budu brzi. */
export async function seal(word = WORD, content = FAKE): Promise<Sealed> {
  const { subtle } = crypto
  const [salt, iv] = [crypto.getRandomValues(new Uint8Array(16)), crypto.getRandomValues(new Uint8Array(12))]
  const base = await subtle.importKey('raw', new TextEncoder().encode(word.toLowerCase()), 'PBKDF2', false, ['deriveKey'])
  const key = await subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 1000 }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt'])
  const data = await subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(content)))
  const text = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes))
  return { iterations: 1000, salt: text(salt), iv: text(iv), data: text(new Uint8Array(data)) }
}
