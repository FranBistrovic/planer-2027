import { addDays, formatShort, weekdayShort, type DateStr } from '../../domain/dates'

/** "Danas", "Jučer" ili "Pon, 11. 1.". */
export const relativeDay = (date: DateStr, today: DateStr) =>
  date === today ? 'Danas' : date === addDays(today, -1) ? 'Jučer' : `${weekdayShort(date)}, ${formatShort(date, today)}`
