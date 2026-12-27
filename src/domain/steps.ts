export const MAX_STEPS = 100_000

/** Cijeli broj, ili skupine od tri znamenke odvojene uvijek istim razdjelnikom: točkom ili razmakom. */
const NUMBER = /^(?:\d+|[1-9]\d{0,2}([. \u00a0\u202f])\d{3}(?:\1\d{3})*)$/

/** Broj koraka iz zalijepljenog teksta. Prihvaća samo broj; sve ostalo je `undefined`. */
export function parseSteps(text: string): number | undefined {
  const value = text.trim()
  if (!NUMBER.test(value)) return undefined
  const count = Number(value.replace(/\D/g, ''))
  return count <= MAX_STEPS ? count : undefined
}
