import type { Category } from '../../data/types'
import type { CalendarItem } from '../../domain/calendar'
import { formatDay, type DateStr } from '../../domain/dates'
import { holidayOn } from '../../domain/holidays'

/** Cijeli sadržaj dana riječima, i ono što u ćeliju ne stane. */
export function dayLabel(date: DateStr, today: DateStr, items: CalendarItem[], categories: Map<string, Category>) {
  const holiday = holidayOn(date)
  return [
    formatDay(date) + (date === today ? ', danas' : ''),
    holiday && (holiday.fullName ?? holiday.name),
    ...items.map((i) => [
      `${categories.get(i.categoryId)?.name ?? ''}: ${i.title}`, i.time, i.kind === 'task' && 'obaveza', i.done && 'gotovo',
    ].filter(Boolean).join(', ')),
  ].filter(Boolean).join('; ')
}
