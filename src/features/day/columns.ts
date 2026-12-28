export type Columns = Record<string, number>

/**
 * Raspoređuje kartice u stupce podjednake visine. Kartica koja već ima stupac
 * ostaje u njemu, da se raspored ne presloži usred unosa.
 */
export function assignColumns(cards: { id: string; size: number }[], count: number, previous: Columns): Columns {
  const heights = Array<number>(count).fill(0)
  const result: Columns = {}
  const place = ({ id, size }: { id: string; size: number }, column: number) => {
    result[id] = column
    heights[column] += size
  }
  const kept = (id: string) => previous[id] < count
  for (const card of cards) if (kept(card.id)) place(card, previous[card.id])
  for (const card of cards) if (!kept(card.id)) place(card, heights.indexOf(Math.min(...heights)))
  return result
}

/**
 * Sljedeći korak pri izjednačavanju stupaca Početne. `moved` je broj kartica koje su
 * prešle desno, a visine su izmjerene s tim rasporedom. Desni stupac zbog prelaska ne
 * smije postati dulji, jer se samo on može rastegnuti (nebo i čaša).
 */
export function balance(moved: number, left: number, right: number, most: number): { moved: number; done: boolean } {
  if (moved > 0 && right > left) return { moved: moved - 1, done: true }
  if (moved < most && left > right) return { moved: moved + 1, done: false }
  return { moved, done: true }
}
