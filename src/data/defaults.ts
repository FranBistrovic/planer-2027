import type { Category, Settings, Shade, Timestamp } from './types'

const CATEGORIES: [name: string, icon: string, shade: Shade][] = [
  ['Faks', 'cap', 1],
  ['Posao', 'case', 3],
  ['Bookclub', 'book', 4],
  ['Zabava', 'ticket', 2],
  ['Trening', 'dumbbell', 5],
  ['Rođendan', 'cake', 6],
  ['Liječnik', 'cross', 3],
]

export function defaultCategories(now: Timestamp): Category[] {
  return CATEGORIES.map(([name, icon, shade], order) => ({
    id: crypto.randomUUID(),
    name,
    icon,
    shade,
    order,
    isTraining: name === 'Trening',
    updatedAt: now,
  }))
}

export function defaultSettings(now: Timestamp): Settings {
  return {
    id: 'settings',
    sleepGoalMin: 480,
    waterGoalMl: 2000,
    theme: 'sustav',
    reduceTransparency: false,
    firstUsedAt: now,
    updatedAt: now,
  }
}
