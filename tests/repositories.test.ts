import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { addCategory, listCategories } from '../src/data/categories'
import { db } from '../src/data/db'
import { addDrink, listDrinks, undoLastDrink } from '../src/data/drinks'
import { listEventsForDay } from '../src/data/events'
import { deleteSleep, saveSleep } from '../src/data/sleep'
import { addTask, deleteTask, listTasksForDay, restoreTask, updateTask } from '../src/data/tasks'
import { addWorkout, deleteWorkout, listWorkouts, updateWorkout } from '../src/data/workouts'

beforeEach(async () => {
  await db.delete()
  await db.open()
})

const DAY = '2027-01-14'

describe('obaveze', () => {
  it('dodavanje, izmjena, kvačica i brisanje', async () => {
    const id = await addTask({ title: 'Prva', categoryId: 'k', date: DAY })
    expect(await listTasksForDay(DAY, DAY)).toMatchObject([{ id, title: 'Prva', date: DAY }])

    await updateTask(id, { doneDate: DAY })
    expect((await db.tasks.get(id))?.doneDate).toBe(DAY)
    await updateTask(id, { doneDate: undefined })
    expect(await db.tasks.get(id)).not.toHaveProperty('doneDate')

    await updateTask(id, { title: 'Druga', categoryId: 'm', date: undefined, note: 'x' })
    const task = await db.tasks.get(id)
    expect(task).toMatchObject({ title: 'Druga', categoryId: 'm', note: 'x' })
    expect(task).not.toHaveProperty('date')

    await deleteTask(id)
    expect(await db.tasks.count()).toBe(0)
  })

  it('vrijeme postoji samo uz datum', async () => {
    const id = await addTask({ title: 'a', categoryId: 'k', date: DAY, time: '14:30' })
    expect((await db.tasks.get(id))?.time).toBe('14:30')
    await updateTask(id, { date: '2027-01-20' })
    expect((await db.tasks.get(id))?.time).toBe('14:30')
    await updateTask(id, { date: undefined })
    const task = await db.tasks.get(id)
    expect(task).not.toHaveProperty('date')
    expect(task).not.toHaveProperty('time')
    const undated = await addTask({ title: 'b', categoryId: 'k', time: '10:00' })
    expect(await db.tasks.get(undated)).not.toHaveProperty('time')
  })

  it('poništeno brisanje vraća obavezu sa svim poljima', async () => {
    const id = await addTask({ title: 'a', categoryId: 'k', date: DAY, time: '14:30', note: 'x' })
    await updateTask(id, { doneDate: DAY })
    const before = (await db.tasks.get(id))!
    await deleteTask(id)
    await restoreTask(before)
    expect(await db.tasks.get(id)).toEqual({ ...before, updatedAt: expect.any(Number) })
  })
})

it('nova kategorija ide na kraj i nije trening', async () => {
  const id = await addCategory({ name: 'Putovanja', icon: 'plane', shade: 4 })
  const last = (await listCategories()).at(-1)
  expect(last).toMatchObject({ id, name: 'Putovanja', icon: 'plane', shade: 4, order: 7, isTraining: false })
})

it('događaji dana: višednevni se vide na svakom danu, cjelodnevni prvi', async () => {
  const event = (id: string, date: string, extra = {}) =>
    ({ id, title: id, date, categoryId: 'k', excludedDates: [], updatedAt: 1, ...extra })
  await db.events.bulkAdd([
    event('u devet', DAY, { startTime: '09:00' }),
    event('višednevni', '2027-01-12', { endDate: DAY }),
    event('jučer', '2027-01-13'),
    event('sutra', '2027-01-15'),
  ])
  expect((await listEventsForDay(DAY)).map((e) => e.id)).toEqual(['višednevni', 'u devet'])
})

describe('tekućina', () => {
  const amounts = async (date: string) => (await listDrinks(date)).map((d) => d.ml)

  it('poništava zadnji unos tog dana, i kad su unosi istodobni', async () => {
    await Promise.all([addDrink(DAY, 200), addDrink(DAY, 300), addDrink('2027-01-13', 500)])
    await addDrink(DAY, 750)
    expect(await amounts(DAY)).toEqual([200, 300, 750])
    await undoLastDrink(DAY)
    await undoLastDrink(DAY)
    expect(await amounts(DAY)).toEqual([200])
    await undoLastDrink(DAY)
    await undoLastDrink(DAY)
    expect(await amounts(DAY)).toEqual([])
    expect(await amounts('2027-01-13')).toEqual([500])
  })
})

it('san: jedan zapis po danu buđenja', async () => {
  await saveSleep({ date: DAY, bedTime: '23:30', wakeTime: '07:00' })
  await saveSleep({ date: DAY, bedTime: '00:15', wakeTime: '07:00' })
  expect(await db.sleep.toArray()).toMatchObject([{ date: DAY, bedTime: '00:15', wakeTime: '07:00' }])
  await deleteSleep(DAY)
  expect(await db.sleep.count()).toBe(0)
})

it('treninzi: dodavanje, izmjena i brisanje', async () => {
  const id = await addWorkout(DAY, { type: 'Joga', durationMin: 30, intensity: 1 })
  await updateWorkout(id, { type: 'Joga', durationMin: 50, intensity: 3, note: 'x' })
  expect(await listWorkouts(DAY)).toMatchObject([{ id, date: DAY, type: 'Joga', durationMin: 50, intensity: 3, note: 'x' }])
  await updateWorkout(id, { type: 'Joga', durationMin: 50, intensity: 3, note: undefined })
  expect((await listWorkouts(DAY))[0]).not.toHaveProperty('note')
  await deleteWorkout(id)
  expect(await listWorkouts(DAY)).toEqual([])
})
