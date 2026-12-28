import type { CalendarItem, CategoryLook } from '../../domain/calendar'
import { formatDay, type DateStr } from '../../domain/dates'
import { holidayOn } from '../../domain/holidays'
import { studyKindName } from '../../domain/study'

/** Cijeli sadržaj dana riječima, i ono što u ćeliju ne stane. */
export function dayLabel(date: DateStr, today: DateStr, items: CalendarItem[], categories: Map<string, CategoryLook>) {
  const holiday = holidayOn(date)
  return [
    formatDay(date) + (date === today ? ', danas' : ''),
    holiday && (holiday.fullName ?? holiday.name),
    ...items.map((i) => [
      `${categories.get(i.categoryId)?.name ?? ''}: ${i.title}`, i.time, studyKindName(i.studyKind), i.kind === 'task' && 'obaveza', i.done && 'gotovo',
    ].filter(Boolean).join(', ')),
  ].filter(Boolean).join('; ')
}
