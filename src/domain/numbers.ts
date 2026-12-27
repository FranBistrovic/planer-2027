/** Tisućice odvojene točkom: 1300 -> "1.300". */
export const formatNumber = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, '.')

/** Broj s ispravnim oblikom imenice: 1 knjiga, 3 knjige, 12 knjiga. */
export function countOf(n: number, one: string, few: string, many: string): string {
  const [last, teens] = [n % 10, n % 100]
  const form = last === 1 && teens !== 11 ? one : last >= 2 && last <= 4 && (teens < 12 || teens > 14) ? few : many
  return `${formatNumber(n)} ${form}`
}
