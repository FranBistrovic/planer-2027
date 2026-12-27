import { sunTimes } from './daylight'

const HALF_HOUR = 30 * 60_000

/** Večer počinje u 18 sati ili pola sata nakon zalaska, što god je ranije. */
export function greeting(now: Date, name?: string): string {
  const hour = now.getHours()
  const evening = hour < 5 || hour >= 18 || now.getTime() >= sunTimes(now).set + HALF_HOUR
  const text = evening ? 'Dobra večer' : hour < 10 ? 'Dobro jutro' : 'Dobar dan'
  return name ? `${text}, ${name}` : text
}
