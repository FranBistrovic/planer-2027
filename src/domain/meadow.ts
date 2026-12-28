import type { DateStr } from './dates'

/**
 * Mjesta za dane na livadi, u mreži 660x300: od jezerca prema rubu, redom od 1. u mjesecu.
 * Dan je uvijek na istom mjestu; šira slika samo ih više razmakne.
 */
export const SPOTS: readonly (readonly [x: number, y: number])[] = [
  [364, 217], [289, 219], [225, 217], [436, 216], [468, 270], [188, 272], [329, 173], [399, 176],
  [257, 172], [154, 216], [514, 218], [471, 175], [189, 174], [119, 275], [543, 271], [294, 135],
  [367, 133], [435, 138], [221, 136], [545, 178], [81, 221], [119, 174], [586, 222], [51, 273],
  [508, 135], [612, 274], [145, 134], [42, 176], [622, 177], [75, 136], [584, 135],
]

/** Mjesto u slici zadane veličine. */
export const spotAt = (i: number, width: number, height: number) => {
  const [x, y] = SPOTS[i]
  return { x: (x * width) / 660, y: y + ((height - 300) * (y - 100)) / 170 }
}

/** Jabuka, kruška, trešnja, šljiva ili breskva. Izvodi se samo iz datuma, pa se nikad ne mijenja. */
export type Species = 1 | 2 | 3 | 4 | 5

export function speciesOf(date: DateStr): Species {
  let hash = 7
  for (const char of date) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return (1 + (((hash ^ (hash >>> 7)) >>> 0) % 5)) as Species
}
