export type DayPhase = 'morning' | 'day' | 'evening'

export const dayPhase = (hour: number): DayPhase =>
  hour < 5 || hour >= 18 ? 'evening' : hour < 10 ? 'morning' : 'day'

const TEXT: Record<DayPhase, string> = { morning: 'Dobro jutro', day: 'Dobar dan', evening: 'Dobra večer' }

export function greeting(hour: number, name?: string): string {
  const text = TEXT[dayPhase(hour)]
  return name ? `${text}, ${name}` : text
}
