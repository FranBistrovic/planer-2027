import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createBackup, importBackup } from '../src/data/backup'
import { parseBackup } from '../src/data/backupFormat'
import { db } from '../src/data/db'
import { addDrink, undoLastDrink } from '../src/data/drinks'
import { saveGoals } from '../src/data/goals'
import { deleteSleep, saveSleep } from '../src/data/sleep'
import { deleteSteps, restoreSteps, saveSteps } from '../src/data/steps'
import { addDays } from '../src/domain/dates'
import { growOrchard, type Stage } from '../src/domain/orchard'
import { isMilestone, streakLabel, streakOf } from '../src/domain/streak'

const DAY = '2027-01-14'
const days = (from: string, count: number, stage: Stage = 1) =>
  Object.fromEntries(Array.from({ length: count }, (_, i) => [addDays(from, i), stage]))

describe('niz dana: pravilo', () => {
  const short = (grown: Record<string, Stage>, today = DAY) => {
    const { current, longest, lit } = streakOf(grown, today)
    return [current, longest, lit]
  }

  it('bez unosa, prvi dan i današnji dan koji još traje', () => {
    expect(short({})).toEqual([0, 0, false])
    expect(short({ [DAY]: 1 })).toEqual([1, 1, true])
    expect(short(days('2027-01-10', 4))).toEqual([4, 4, false])
    expect(short(days('2027-01-10', 5, 3))).toEqual([5, 5, true])
  })

  it('propušten dan prekida niz, a najduži ostaje', () => {
    expect(short(days('2027-01-05', 8))).toEqual([0, 8, false])
    expect(short({ ...days('2027-01-05', 8), [DAY]: 2 })).toEqual([1, 8, true])
  })

  it('budući dani ne ulaze ni u trenutačni ni u najduži', () => {
    expect(short(days('2027-01-13', 10))).toEqual([2, 2, true])
    expect(short(days('2027-01-15', 10))).toEqual([0, 0, false])
  })

  it('prijelaz mjeseca, godine, prijestupnog dana i računanja vremena', () => {
    expect(short(days('2026-11-28', 48))).toEqual([48, 48, true])
    expect(short(days('2028-02-27', 4), '2028-03-01')).toEqual([4, 4, true])
    expect(short(days('2027-03-26', 5), '2027-03-30')).toEqual([5, 5, true])
    expect(short(days('2027-10-29', 5), '2027-11-02')).toEqual([5, 5, true])
  })

  it('u ponoć ispunjen dan ostaje u nizu, a neispunjen ga završava', () => {
    expect(short(days('2027-01-12', 3), '2027-01-15')).toEqual([3, 3, false])
    expect(short(days('2027-01-12', 2), '2027-01-15')).toEqual([0, 2, false])
  })

  it('hrvatski oblici i svečani dani', () => {
    const label = (current: number) => streakLabel({ today: DAY, current, longest: current, lit: false })
    expect([0, 1, 2, 5, 11, 12, 21, 22, 101, 111, 365].map(label)).toEqual([
      'Danas počinje novi niz', '1 dan zaredom', '2 dana zaredom', '5 dana zaredom', '11 dana zaredom', '12 dana zaredom',
      '21 dan zaredom', '22 dana zaredom', '101 dan zaredom', '111 dana zaredom', '365 dana zaredom',
    ])
    expect([1, 6, 7, 8, 30, 100, 364, 365].filter(isMilestone)).toEqual([7, 30, 100, 365])
  })
})

describe('niz dana: iz baze', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2027, 0, 14, 10) })
    await db.delete()
    await db.open()
  })
  afterEach(() => { vi.useRealTimers() })

  const streak = async () => {
    const { current, longest } = streakOf(growOrchard({
      sleep: await db.sleep.toArray(), drinks: await db.drinks.toArray(), steps: await db.steps.toArray(), goals: await db.goals.toArray(),
    }), DAY)
    return [current, longest]
  }
  const water = async (...dates: string[]) => { for (const date of dates) await addDrink(date, 2000) }

  it('naknadni unos spaja dva niza, a "Poništi", ispravak i brisanje ih opet razdvajaju', async () => {
    await water('2027-01-09', '2027-01-10', '2027-01-11', '2027-01-13', DAY)
    expect(await streak()).toEqual([2, 3])
    // Dovoljan je bilo koji od tri cilja.
    await water('2027-01-12')
    expect(await streak()).toEqual([6, 6])
    await undoLastDrink('2027-01-12')
    expect(await streak()).toEqual([2, 3])
    await saveSleep({ date: '2027-01-12', bedTime: '23:00', wakeTime: '07:00' })
    expect(await streak()).toEqual([6, 6])
    await deleteSleep('2027-01-12')
    expect(await streak()).toEqual([2, 3])
    await saveSteps('2027-01-12', 10_000)
    expect(await streak()).toEqual([6, 6])
    const steps = (await db.steps.get('2027-01-12'))!
    await deleteSteps('2027-01-12')
    expect(await streak()).toEqual([2, 3])
    await restoreSteps(steps)
    expect(await streak()).toEqual([6, 6])
    await saveSteps('2027-01-12', 9999)
    expect(await streak()).toEqual([2, 3])
  })

  it('stroži cilj ne mijenja prošle dane, a blaži ih ne dodaje', async () => {
    await water('2027-01-12', '2027-01-13')
    await addDrink('2027-01-11', 1500)
    await saveGoals({ sleepGoalMin: 480, waterGoalMl: 3000, stepGoal: 10_000 })
    expect(await streak()).toEqual([2, 2])
    await saveGoals({ sleepGoalMin: 480, waterGoalMl: 1000, stepGoal: 10_000 })
    expect(await streak()).toEqual([2, 2])
    await addDrink(DAY, 1000)
    expect(await streak()).toEqual([3, 3])
  })

  it('izvoz i uvoz vraćaju isti niz', async () => {
    await db.goals.put({ from: '2027-01-12', sleepGoalMin: 480, waterGoalMl: 1000, stepGoal: 10_000, updatedAt: 1 })
    await water('2026-12-30', '2026-12-31', '2027-01-01')
    await addDrink('2027-01-12', 1000)
    await addDrink('2027-01-13', 1000)
    const before = await streak()
    expect(before).toEqual([2, 3])
    const { json } = await createBackup()
    await db.delete()
    await db.open()
    expect(await streak()).toEqual([0, 0])
    const result = parseBackup(json)
    if (!result.ok) throw new Error(result.reason)
    await importBackup(result.backup)
    expect(await streak()).toEqual(before)
  })
})
