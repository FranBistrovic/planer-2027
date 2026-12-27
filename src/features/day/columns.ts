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
