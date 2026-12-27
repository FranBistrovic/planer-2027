import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { addCategory, listCategories } from '../src/data/categories'
import { db } from '../src/data/db'
import { listEventsForDay } from '../src/data/events'
import { addTask, deleteTask, listTasksForDay, updateTask } from '../src/data/tasks'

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
