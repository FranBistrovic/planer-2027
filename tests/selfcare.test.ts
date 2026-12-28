import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../src/data/db'
import { addDrink, undoLastDrink } from '../src/data/drinks'
import { saveGoals } from '../src/data/goals'
import { deleteMood, restoreMood, setMood, setMoodText } from '../src/data/moods'
import { deleteSteps, restoreSteps, saveSteps } from '../src/data/steps'
import { saveSleep } from '../src/data/sleep'
import type { Goals } from '../src/data/types'
import { datesOfMonth, inMonth } from '../src/domain/dates'
import { speciesOf, SPOTS } from '../src/domain/meadow'
import { describeOrchard, goalsOn, growOrchard, stageOf } from '../src/domain/orchard'
import { parseSteps } from '../src/domain/steps'

const DAY = '2027-01-14'
const GOALS = { sleepGoalMin: 480, waterGoalMl: 2000, stepGoal: 10_000 }
const sleep = (bedTime: string, wakeTime: string) => ({ bedTime, wakeTime })

describe('koraci: zalijepljeni tekst', () => {
  it.each([
    ['10432', 10432], ['10.432', 10432], ['10 432', 10432], ['10\u00a0432', 10432], ['10\u202f432', 10432],
    ['  9850\n', 9850], ['0', 0], ['100.000', 100_000],
  ])('prihvaća %j', (text, count) => expect(parseSteps(text)).toBe(count))

  it.each([
    '', '   ', 'tekst', '10432 koraka', '10,5', '10.5', '0.432', '10,432', '-5', '+5', '1e4', '10.43', '1.0432', '10.432 100',
    '100001', '100.001', '10432\n9850', '99999999999999999999',
  ])('odbija %j', (text) => expect(parseSteps(text)).toBeUndefined())
})

describe('voćnjak: livada', () => {
  it('31 mjesto, dovoljno razmaknuto za zaseban dodir', () => {
    expect(SPOTS).toHaveLength(31)
    const gaps = SPOTS.flatMap(([x, y], i) => SPOTS.slice(i + 1).map(([u, v]) => Math.hypot(x - u, y - v)))
    expect(Math.min(...gaps)).toBeGreaterThan(47)
  })

  it('vrsta ovisi samo o datumu, a u svakom mjesecu ih je više', () => {
    // Zapisane vrijednosti: promjena izračuna zamijenila bi već narasla stabla.
    expect(datesOfMonth('2027-01').slice(0, 8).map(speciesOf)).toEqual([5, 1, 3, 4, 1, 2, 3, 4])
    for (let m = 1; m <= 12; m++) {
      const kinds = new Set(datesOfMonth(`2027-${String(m).padStart(2, '0')}`).map(speciesOf))
      expect(kinds.size).toBeGreaterThanOrEqual(4)
    }
  })

  it('dani mjeseca i naziv u rečenici', () => {
    expect(['2027-02', '2028-02', '2027-04', '2027-12'].map((m) => datesOfMonth(m).length)).toEqual([28, 29, 30, 31])
    expect(datesOfMonth('2027-12').at(-1)).toBe('2027-12-31')
    expect([inMonth('2027-01'), inMonth('2027-11')]).toEqual(['U siječnju', 'U studenome'])
  })
})

describe('voćnjak: pravila', () => {
  it('0 do 3 cilja, točno na cilju i jedan ispod', () => {
    expect(stageOf({ drinks: [] }, GOALS)).toBe(0)
    expect(stageOf({ drinks: [{ ml: 1999 }], steps: { count: 9999 }, sleep: sleep('23:01', '07:00') }, GOALS)).toBe(0)
    expect(stageOf({ drinks: [{ ml: 1500 }, { ml: 500 }] }, GOALS)).toBe(1)
    expect(stageOf({ drinks: [{ ml: 2000 }], steps: { count: 10_000 } }, GOALS)).toBe(2)
    expect(stageOf({ drinks: [{ ml: 2000 }], steps: { count: 10_000 }, sleep: sleep('23:00', '07:00') }, GOALS)).toBe(3)
  })

  it('san dulji od 16 h ne broji se', () => {
    expect(stageOf({ drinks: [], sleep: sleep('15:00', '07:00') }, GOALS)).toBe(1)
    expect(stageOf({ drinks: [], sleep: sleep('14:55', '07:00') }, GOALS)).toBe(0)
  })

  it('bez unosa nema ispunjenog cilja ni kad je cilj nula', () => {
    expect(stageOf({ drinks: [] }, { sleepGoalMin: 0, waterGoalMl: 0, stepGoal: 0 })).toBe(0)
  })

  it('za svaki dan vrijede tadašnji ciljevi, i na prijestupni dan', () => {
    const goals: Goals[] = [
      { from: '2028-02-29', ...GOALS, waterGoalMl: 1000, updatedAt: 1 },
      { from: '0001-01-01', ...GOALS, updatedAt: 1 },
    ]
    const drink = (date: string) => ({ id: date, date, ml: 1000, createdAt: 1, updatedAt: 1 })
    const drinks = ['2028-02-28', '2028-02-29', '2028-03-01'].map(drink)
    expect(growOrchard({ sleep: [], drinks, steps: [], goals })).toEqual({ '2028-02-29': 1, '2028-03-01': 1 })
    expect(goalsOn([], DAY)).toEqual(GOALS)
  })

  it('opis broji pravilnim oblicima', () => {
    const n = (count: number, stage: 1 | 2 | 3) => Array<1 | 2 | 3>(count).fill(stage)
    expect(describeOrchard([])).toBe('')
    expect(describeOrchard([0, 0])).toBe('')
    expect(describeOrchard([...n(1, 3), ...n(3, 2), ...n(5, 1)])).toBe('1 stablo, 3 mladice, 5 klica')
    expect(describeOrchard([...n(22, 3), ...n(12, 2), ...n(21, 1)])).toBe('22 stabla, 12 mladica, 21 klica')
    expect(describeOrchard(n(11, 3))).toBe('11 stabala')
  })
})

describe('u bazi', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2027, 0, 14, 10) })
    await db.delete()
    await db.open()
  })
  afterEach(() => { vi.useRealTimers() })

  const grown = async () => growOrchard({
    sleep: await db.sleep.toArray(), drinks: await db.drinks.toArray(), steps: await db.steps.toArray(), goals: await db.goals.toArray(),
  })
  async function tree(date: string) {
    await saveSleep({ date, ...sleep('23:00', '07:00') })
    await addDrink(date, 2000)
    await saveSteps(date, 10_000)
  }

  it('unos za prošli dan, Poništi i ispravak mijenjaju samo taj dan', async () => {
    await tree('2027-01-12')
    await tree('2027-01-13')
    expect(await grown()).toEqual({ '2027-01-12': 3, '2027-01-13': 3 })
    await undoLastDrink('2027-01-13')
    expect(await grown()).toEqual({ '2027-01-12': 3, '2027-01-13': 2 })
    await saveSteps('2027-01-13', 9999)
    expect(await grown()).toEqual({ '2027-01-12': 3, '2027-01-13': 1 })
  })

  it('novi ciljevi vrijede od danas i ne mijenjaju ranije dane; druga promjena istog dana zamjenjuje prvu', async () => {
    await tree('2027-01-13')
    await addDrink(DAY, 1500)
    await saveGoals({ ...GOALS, waterGoalMl: 3000 })
    await saveGoals({ sleepGoalMin: 540, waterGoalMl: 1500, stepGoal: 12_000 })
    expect(await grown()).toEqual({ '2027-01-13': 3, [DAY]: 1 })
    expect((await db.goals.toArray()).map((g) => [g.from, g.waterGoalMl])).toEqual([['0001-01-01', 2000], [DAY, 1500]])
  })

  it('već naraslo današnje stablo ostaje, a novi ciljevi počinju sutra', async () => {
    await tree(DAY)
    await saveGoals({ ...GOALS, waterGoalMl: 3000 })
    expect(await grown()).toEqual({ [DAY]: 3 })
    const goals = await db.goals.toArray()
    expect(goalsOn(goals, DAY).waterGoalMl).toBe(2000)
    expect(goalsOn(goals, '2027-01-15').waterGoalMl).toBe(3000)

    // Kad ispravak smanji stablo, zadnja promjena vrijedi odmah i ostaje i sutra.
    await saveSteps(DAY, 1)
    await saveGoals({ ...GOALS, waterGoalMl: 1800 })
    const later = await db.goals.toArray()
    expect([DAY, '2027-01-15'].map((d) => goalsOn(later, d).waterGoalMl)).toEqual([1800, 1800])
  })

  it('spremanje bez izmjene ne stvara novi zapis', async () => {
    await tree(DAY)
    expect(await saveGoals({ ...GOALS })).toBe('0001-01-01')
    expect(await db.goals.count()).toBe(1)
  })

  it('lijekovi, treninzi i raspoloženje ne utječu', async () => {
    await setMood(DAY, 5)
    await db.workouts.add({ id: 'w', date: DAY, type: 'Joga', durationMin: 60, intensity: 2, createdAt: 1, updatedAt: 1 })
    await db.medicationIntakes.add({ id: 'i', medicationId: 'm', date: DAY, createdAt: 1, updatedAt: 1 })
    expect(await grown()).toEqual({})
  })

  it('koraci: jedan zapis po danu, bez zbrajanja; neispravan se ne sprema', async () => {
    await saveSteps(DAY, 5000)
    await saveSteps(DAY, 7000)
    expect(await db.steps.toArray()).toMatchObject([{ date: DAY, count: 7000 }])
    for (const bad of [-1, 1.5, 100_001, NaN]) await expect(saveSteps(DAY, bad)).rejects.toThrow()
    const [steps] = await db.steps.toArray()
    await deleteSteps(DAY)
    expect(await db.steps.count()).toBe(0)
    await restoreSteps(steps)
    expect(await db.steps.toArray()).toMatchObject([{ date: DAY, count: 7000 }])
  })

  it('raspoloženje: jedno po danu, promjena čuva rečenicu, uklanjanje se može poništiti', async () => {
    await setMoodText(DAY, 'bez raspoloženja')
    expect(await db.moods.count()).toBe(0)
    await setMood(DAY, 2)
    await setMoodText(DAY, 'rečenica')
    await setMood(DAY, 4)
    expect(await db.moods.toArray()).toMatchObject([{ date: DAY, score: 4, text: 'rečenica' }])
    const [mood] = await db.moods.toArray()
    await deleteMood(DAY)
    expect(await db.moods.count()).toBe(0)
    await restoreMood(mood)
    expect(await db.moods.toArray()).toMatchObject([{ score: 4, text: 'rečenica' }])
    await setMoodText(DAY, '  ')
    expect((await db.moods.get(DAY))).not.toHaveProperty('text')
  })
})
