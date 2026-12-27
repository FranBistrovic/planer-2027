import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  addDays, addMonths, formatDay, formatMonth, formatWeek, isDateStr, isMonthStr, isYearStr, startOfWeek, today, weekdayIndex,
} from '../src/domain/dates'

afterEach(() => vi.useRealTimers())

describe('datumi', () => {
  it('današnji dan je lokalni, i tik iza ponoći i tik prije nje', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2027, 0, 14, 0, 5))
    expect(today()).toBe('2027-01-14')
    vi.setSystemTime(new Date(2027, 0, 14, 23, 55))
    expect(today()).toBe('2027-01-14')
  })

  it('prelazi rub godine i prijestupni dan', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31')
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01')
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
    expect(addMonths('2026-12', 1)).toBe('2027-01')
    expect(addMonths('2027-01', -1)).toBe('2026-12')
  })

  it('svaki dan 2027. slijedi točno jedan za drugim, i kad se pomiče sat', () => {
    let date = '2027-01-01'
    for (let i = 0; i < 365; i++) {
      const next = addDays(date, 1)
      expect(next > date).toBe(true)
      expect(addDays(next, -1)).toBe(date)
      expect(weekdayIndex(next)).toBe((weekdayIndex(date) + 1) % 7)
      date = next
    }
    expect(date).toBe('2028-01-01')
  })

  it('prvi tjedan 2027. počinje 28. 12. 2026.', () => {
    expect(startOfWeek('2027-01-01')).toBe('2026-12-28')
    expect(startOfWeek('2027-01-03')).toBe('2026-12-28')
    expect(startOfWeek('2027-01-04')).toBe('2027-01-04')
    expect(startOfWeek('2027-12-31')).toBe('2027-12-27')
  })

  it('odbija neispravne vrijednosti iz adrese', () => {
    expect(isDateStr('2027-02-28')).toBe(true)
    for (const bad of [undefined, '', '2027-02-29', '2027-13-01', '2027-1-1', 'danas', '10000-01-01']) {
      expect(isDateStr(bad)).toBe(false)
    }
    expect(isMonthStr('2027-12')).toBe(true)
    expect(isMonthStr('2027-13')).toBe(false)
    expect(isMonthStr(undefined)).toBe(false)
    expect(isYearStr('2027')).toBe(true)
    expect(isYearStr('27')).toBe(false)
  })

  it('ispisuje datume na hrvatskom', () => {
    expect(formatDay('2027-01-14')).toBe('Četvrtak, 14. siječnja')
    expect(formatMonth('2027-02')).toBe('Veljača 2027.')
    expect(formatWeek('2026-12-28')).toEqual({ range: '28. prosinca – 3. siječnja', years: '2026./2027.' })
    expect(formatWeek('2027-01-04')).toEqual({ range: '4. – 10. siječnja', years: '2027.' })
  })
})
