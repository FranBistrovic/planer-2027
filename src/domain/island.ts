import type { DateStr } from './dates'

/**
 * Mjesta za dane na otoku, u mreži 940x660: od jezerca prema rubu, redom od 1. u mjesecu.
 * Svaka dva razmaknuta su barem 95, pa se i 31 stablo može zasebno dodirnuti.
 */
export const SPOTS: readonly (readonly [x: number, y: number])[] = [
  [592, 294], [687, 308], [441, 347], [747, 386], [499, 269], [480, 434], [831, 338], [771, 261],
  [651, 218], [345, 335], [403, 259], [385, 430], [559, 190], [871, 250], [290, 416], [464, 180],
  [252, 307], [720, 151], [814, 173], [198, 389], [368, 169], [260, 211], [167, 262], [635, 105],
  [115, 343], [539, 93], [424, 91], [296, 107], [68, 259], [203, 133], [119, 178],
]

/** Jabuka, kruška, trešnja, šljiva ili breskva. Izvodi se samo iz datuma, pa se nikad ne mijenja. */
export type Species = 1 | 2 | 3 | 4 | 5

export function speciesOf(date: DateStr): Species {
  let hash = 7
  for (const char of date) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return (1 + (((hash ^ (hash >>> 7)) >>> 0) % 5)) as Species
}
