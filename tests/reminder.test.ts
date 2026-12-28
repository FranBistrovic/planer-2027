import { expect, it } from 'vitest'
import { isBackupDue } from '../src/domain/reminder'

const at = (month: number, day: number, hour = 12) => new Date(2027, month - 1, day, hour).getTime()

it('podsjetnik na kopiju javlja se 30 dana nakon zadnje, odnosno prvog korištenja', () => {
  const firstUsedAt = at(1, 1, 23)
  expect(isBackupDue('2027-01-30', { firstUsedAt })).toBe(false)
  expect(isBackupDue('2027-01-31', { firstUsedAt })).toBe(true)
  // Zadnja kopija je važnija od prvog korištenja, i preko pomaka sata.
  const lastBackupAt = at(3, 10, 0)
  expect(isBackupDue('2027-04-08', { firstUsedAt, lastBackupAt })).toBe(false)
  expect(isBackupDue('2027-04-09', { firstUsedAt, lastBackupAt })).toBe(true)
  expect(isBackupDue('2027-01-01', { firstUsedAt, lastBackupAt })).toBe(false)
  expect(isBackupDue('2027-04-09', {})).toBe(false)
})
