/** Bez velikih slova i dijakritika; đ se ne rastavlja samo. */
export const plain = (text: string) => text.toLowerCase().replaceAll('đ', 'd').normalize('NFD').replace(/\p{M}/gu, '')

/** Svaka riječ upita mora biti u tekstu. */
export function matchesText(text: string, query: string): boolean {
  const searched = plain(text)
  return plain(query).split(/\s+/).every((word) => searched.includes(word))
}
