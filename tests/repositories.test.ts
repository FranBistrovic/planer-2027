import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { addCategory, countItems, deleteCategory, listCategories, updateCategory } from '../src/data/categories'
import { db } from '../src/data/db'
import { addDrink, listDrinks, undoLastDrink } from '../src/data/drinks'
import {
  addEvent, deleteEvent, deleteOccurrence, eventToTask, listEventsForDay, listTrained, restoreEvent, restoreOccurrence, taskToEvent, updateEvent,
} from '../src/data/events'
import { deleteSleep, saveSleep } from '../src/data/sleep'
import { addTask, deleteTask, listTasksForDay, restoreTask, updateTask } from '../src/data/tasks'
import { addPlannedWorkout, addWorkout, deleteWorkout, listWorkouts, updateWorkout } from '../src/data/workouts'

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
  expect((await listEventsForDay(DAY)).map((o) => o.event.id)).toEqual(['višednevni', 'u devet'])
})

describe('događaji', () => {
  const fields = { title: 'Pilates', categoryId: 'k', date: '2027-01-05', startTime: '18:30', endTime: '19:30', recurrence: { freq: 'weekly' as const } }

  it('prazna polja se ne spremaju, a kraj postoji samo uz početak', async () => {
    const id = await addEvent({ title: 'a', categoryId: 'k', date: DAY, endDate: DAY, startTime: undefined, endTime: '10:00', note: undefined })
    expect(await db.events.get(id)).toEqual({ id, title: 'a', categoryId: 'k', date: DAY, excludedDates: [], updatedAt: expect.any(Number) })
  })

  it('samo to pojavljivanje, pa poništavanje; ostala ostaju', async () => {
    const id = await addEvent(fields)
    const before = (await db.events.get(id))!
    await deleteOccurrence(id, '2027-01-12')
    await deleteOccurrence(id, '2027-01-12')
    expect((await db.events.get(id))?.excludedDates).toEqual(['2027-01-12'])
    expect(await listEventsForDay('2027-01-12')).toEqual([])
    expect(await listEventsForDay('2027-01-19')).toHaveLength(1)
    // Poništavanje ne vraća naslov koji je u međuvremenu promijenjen.
    await updateEvent(id, { ...fields, title: 'Joga' })
    await restoreOccurrence(before, '2027-01-12')
    expect(await db.events.get(id)).toMatchObject({ title: 'Joga', excludedDates: [] })
  })

  it('niz bez ijednog pojavljivanja briše se cijeli i može se vratiti', async () => {
    const id = await addEvent({ ...fields, recurrence: { freq: 'weekly', until: '2027-01-12' } })
    await deleteOccurrence(id, '2027-01-05')
    const before = (await db.events.get(id))!
    await deleteOccurrence(id, '2027-01-12')
    expect(await db.events.count()).toBe(0)
    await restoreOccurrence(before, '2027-01-12')
    expect((await db.events.get(id))?.excludedDates).toEqual(['2027-01-05'])
  })

  it('promjena početka ili učestalosti prazni obrisane dane, ostale izmjene ih čuvaju, a treninzi ostaju', async () => {
    const id = await addEvent(fields)
    const [occurrence] = await listEventsForDay('2027-01-05')
    await addPlannedWorkout(occurrence, { type: 'Pilates', durationMin: 60, intensity: 2, note: undefined })
    const exclude = () => deleteOccurrence(id, '2027-01-12')
    const excluded = async () => (await db.events.get(id))!.excludedDates

    await exclude()
    await updateEvent(id, { ...fields, title: 'b', categoryId: 'm', startTime: '17:00', recurrence: { freq: 'weekly', until: '2027-06-30' } })
    expect(await excluded()).toEqual(['2027-01-12'])
    await updateEvent(id, { ...fields, recurrence: { freq: 'daily' } })
    expect(await excluded()).toEqual([])
    await exclude()
    await updateEvent(id, { ...fields, date: '2027-01-06', recurrence: { freq: 'daily' } })
    expect(await excluded()).toEqual([])
    expect(await db.workouts.count()).toBe(1)
  })

  it('"Odrađeno" stvara jedan trening; brisanjem je plan opet neodrađen', async () => {
    const id = await addEvent(fields)
    const [occurrence] = await listEventsForDay('2027-01-12')
    const workout = { type: 'Pilates', durationMin: 60, intensity: 2 as const, note: undefined }
    const [a, b] = await Promise.all([addPlannedWorkout(occurrence, workout), addPlannedWorkout(occurrence, workout)])
    expect(a).toBe(b)
    expect(await listWorkouts('2027-01-12')).toMatchObject([{ id: a, eventId: id, occurrenceDate: '2027-01-12' }])
    // Drugo pojavljivanje istog niza ostaje neodrađeno, a izmjena treninga ne prekida vezu.
    await updateWorkout(a, { ...workout, durationMin: 45 })
    expect([...(await listTrained([id]))]).toEqual([`${id} 2027-01-12`])
    const event = (await db.events.get(id))!
    await deleteEvent(id)
    expect(await db.workouts.count()).toBe(1)
    await restoreEvent(event)
    await deleteWorkout(a)
    expect((await listTrained([id])).size).toBe(0)
  })
})

describe('vrsta i pretvaranje', () => {
  const lecture = { title: 'Statistika', categoryId: 'k', date: '2027-01-07', startTime: '09:00', endTime: '10:30', studyKind: 'lecture' as const, recurrence: { freq: 'weekly' as const } }
  const stamped = <T extends object>(record: T) => ({ ...record, updatedAt: expect.any(Number) })

  it('vrsta se sprema, mijenja i uklanja, ispit se ne ponavlja, a "Poništi" vraća cijeli niz', async () => {
    const id = await addEvent(lecture)
    await deleteOccurrence(id, DAY)
    const before = (await db.events.get(id))!
    expect(before.studyKind).toBe('lecture')
    const undo = await updateEvent(id, { ...lecture, date: '2027-01-21', studyKind: 'exam' })
    const exam = await db.events.get(id)
    expect(exam).toMatchObject({ studyKind: 'exam', date: '2027-01-21', excludedDates: [] })
    expect(exam).not.toHaveProperty('recurrence')
    await undo()
    expect(await db.events.toArray()).toEqual([stamped(before)])
    await updateEvent(id, { ...lecture, studyKind: undefined })
    expect(await db.events.get(id)).not.toHaveProperty('studyKind')
    // Obrisani događaj "Poništi" izmjene ne vraća.
    await deleteEvent(id)
    await undo()
    expect(await db.events.count()).toBe(0)
  })

  it('obaveza u događaj i natrag, bez dvostrukog unosa', async () => {
    const id = await addTask({ title: 'Kolokvij', categoryId: 'k', date: DAY, time: '08:00', note: 'x' })
    await updateTask(id, { doneDate: DAY })
    const before = (await db.tasks.get(id))!
    const undo = await taskToEvent(id, { title: 'Kolokvij', categoryId: 'k', date: DAY, startTime: '08:00', note: 'x', studyKind: 'exam' })
    expect(await db.tasks.count()).toBe(0)
    expect(await db.events.toArray()).toMatchObject([{ id, studyKind: 'exam', date: DAY, startTime: '08:00', note: 'x' }])
    await undo()
    await undo()
    expect(await db.events.count()).toBe(0)
    expect(await db.tasks.toArray()).toEqual([stamped(before)])
  })

  it('niz u jednu obavezu, a "Poništi" vraća niz s obrisanim danima', async () => {
    const id = await addEvent(lecture)
    await deleteOccurrence(id, DAY)
    const before = (await db.events.get(id))!
    const undo = await eventToTask(id, { title: 'Statistika', categoryId: 'k', time: '09:00' })
    expect(await db.events.count()).toBe(0)
    const [task] = await db.tasks.toArray()
    expect(task).toMatchObject({ id, title: 'Statistika' })
    expect(task).not.toHaveProperty('time')
    await undo()
    expect(await db.tasks.count()).toBe(0)
    expect(await db.events.toArray()).toEqual([stamped(before)])
  })

  it('neuspjelo pretvaranje ne mijenja ništa', async () => {
    const id = await addTask({ title: 'a', categoryId: 'k', date: DAY })
    await db.events.add({ id, title: 'isti ID', categoryId: 'k', date: DAY, excludedDates: [], updatedAt: 1 })
    await expect(taskToEvent(id, lecture)).rejects.toThrow()
    await expect(eventToTask(id, { title: 'a', categoryId: 'k' })).rejects.toThrow()
    await expect(taskToEvent('nema', lecture)).rejects.toThrow()
    expect([await db.tasks.count(), await db.events.count()]).toEqual([1, 1])
  })
})

it('brisanje kategorije seli sadržaj, a Faks i Trening ne mogu se obrisati', async () => {
  const [study, work, club, , training] = await listCategories()
  await db.categories.update(study.id, { name: 'Fakultet' })
  const task = await addTask({ title: 't', categoryId: work.id })
  const event = await addEvent({ title: 'e', categoryId: work.id, date: DAY })
  for (const { id } of [study, training]) await expect(deleteCategory(id, club.id)).rejects.toThrow()
  await expect(deleteCategory(work.id, work.id)).rejects.toThrow()
  await expect(deleteCategory(work.id, 'nepostojeća')).rejects.toThrow()
  expect(await db.categories.count()).toBe(7)
  await expect(deleteCategory(work.id)).rejects.toThrow()
  expect(await countItems(work.id)).toBe(2)
  const undo = await deleteCategory(work.id, club.id)
  expect((await listCategories()).map((c) => c.name)).not.toContain('Posao')
  expect((await db.tasks.get(task))?.categoryId).toBe(club.id)
  expect((await db.events.get(event))?.categoryId).toBe(club.id)

  // "Poništi" vraća samo preseljeno, a ne i ono što je u međuvremenu promijenjeno.
  const own = await addTask({ title: 'o', categoryId: club.id })
  await updateTask(task, { categoryId: study.id })
  await undo()
  expect(await db.categories.get(work.id)).toEqual(work)
  expect((await db.events.get(event))?.categoryId).toBe(work.id)
  expect((await db.tasks.get(task))?.categoryId).toBe(study.id)
  expect((await db.tasks.get(own))?.categoryId).toBe(club.id)
})

it('kategorija: promjena naziva čuva oznaku Faks, a prazna se briše bez zamjenske', async () => {
  const [study, work] = await listCategories()
  await updateCategory(study.id, { name: 'Studij', icon: 'book', shade: 6 })
  expect(await db.categories.get(study.id)).toMatchObject({ name: 'Studij', icon: 'book', shade: 6, isStudy: true, order: study.order })
  await expect(deleteCategory(study.id)).rejects.toThrow()
  await deleteCategory(work.id)
  expect(await db.categories.get(work.id)).toBeUndefined()
  await expect(updateCategory(work.id, { name: 'x', icon: 'book', shade: 1 })).rejects.toThrow()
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
