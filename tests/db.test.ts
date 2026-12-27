import 'fake-indexeddb/auto'
import { Dexie } from 'dexie'
import { afterEach, describe, expect, it } from 'vitest'
import { PlannerDb } from '../src/data/db'
import { categoryIconName } from '../src/ui/icons'

const NAME = 'test-planer'
let db: PlannerDb

afterEach(async () => {
  db.close()
  await Dexie.delete(NAME)
})

describe('baza', () => {
  it('ima sve tablice i indekse iz plana', async () => {
    db = new PlannerDb(NAME)
    await db.open()
    const schema = Object.fromEntries(
      db.tables.map((t) => [t.name, [t.schema.primKey.name, ...t.schema.indexes.map((i) => i.name)].join(', ')]),
    )
    expect(schema).toEqual({
      sleep: 'date',
      drinks: 'id, date',
      workouts: 'id, date, eventId',
      dayNotes: 'date',
      events: 'id, date, categoryId',
      categories: 'id',
      tasks: 'id, date, categoryId, doneDate',
      books: 'id, finishedDate',
      covers: 'bookId',
      settings: 'id',
      importBackup: 'id',
      medications: 'id',
      medicationPlans: '[medicationId+from]',
      medicationIntakes: 'id, date, medicationId',
    })
  })

  it('nova baza dobiva samo početne kategorije i postavke, bez imena', async () => {
    db = new PlannerDb(NAME)
    const categories = (await db.categories.toArray()).sort((a, b) => a.order - b.order)
    expect(categories.map((c) => c.name)).toEqual(['Faks', 'Posao', 'Bookclub', 'Zabava', 'Trening', 'Rođendan', 'Liječnik'])
    expect(categories.filter((c) => c.isTraining).map((c) => c.name)).toEqual(['Trening'])
    for (const c of categories) expect(categoryIconName(c.icon)).toBe(c.icon)

    const settings = await db.settings.toArray()
    expect(settings).toHaveLength(1)
    expect(settings[0]).toMatchObject({ sleepGoalMin: 480, waterGoalMl: 2000, theme: 'sustav', reduceTransparency: false })
    expect(settings[0].name).toBeUndefined()

    for (const table of db.tables) {
      if (table.name !== 'categories' && table.name !== 'settings') expect(await table.count()).toBe(0)
    }
  })

  it('prijelaz s objavljene verzije 1 čuva svaki zapis i dodaje prazne tablice lijekova', async () => {
    // Doslovna shema verzije 1; ne smije se mijenjati zajedno s kodom.
    const old = new Dexie(NAME)
    old.version(1).stores({
      sleep: 'date',
      drinks: 'id, date',
      workouts: 'id, date, eventId',
      dayNotes: 'date',
      events: 'id, date, categoryId',
      categories: 'id',
      tasks: 'id, date, categoryId, doneDate',
      books: 'id, finishedDate',
      covers: 'bookId',
      settings: 'id',
      importBackup: 'id',
    })
    const date = '2027-01-14'
    const records: Record<string, object> = {
      sleep: { date, bedTime: '23:30', wakeTime: '07:00', updatedAt: 1 },
      drinks: { id: 'd', date, ml: 700, createdAt: 1, updatedAt: 1 },
      workouts: { id: 'w', date, type: 'Joga', durationMin: 30, intensity: 1, createdAt: 1, updatedAt: 1 },
      dayNotes: { date, text: 'bilješka', updatedAt: 1 },
      events: { id: 'e', title: 'e', date, categoryId: 'k', excludedDates: [], updatedAt: 1 },
      categories: { id: 'k', name: 'Vlastita', shade: 2, icon: 'star', order: 0, isTraining: false, updatedAt: 1 },
      tasks: { id: 't', title: 't', categoryId: 'k', date, time: '14:30', createdAt: 1, updatedAt: 1 },
      books: { id: 'b', title: 'b', coverShade: 1, quotes: ['c'], createdAt: 1, updatedAt: 1 },
      covers: { bookId: 'b', data: new Uint8Array([1, 2, 3]).buffer, mime: 'image/jpeg', updatedAt: 1 },
      settings: { id: 'settings', name: 'x', sleepGoalMin: 450, waterGoalMl: 1800, theme: 'tamna', reduceTransparency: true, firstUsedAt: 1, updatedAt: 1 },
      importBackup: { id: 'importBackup', createdAt: 1, schemaVersion: 1, data: {}, updatedAt: 1 },
    }
    expect(old.tables.map((t) => t.name).sort()).toEqual(Object.keys(records).sort())
    for (const [table, record] of Object.entries(records)) await old.table(table).add(record)
    old.close()

    db = new PlannerDb(NAME)
    await db.open()
    expect(db.verno).toBe(2)
    for (const [table, record] of Object.entries(records)) expect(await db.table(table).toArray(), table).toEqual([record])
    for (const table of [db.medications, db.medicationPlans, db.medicationIntakes]) expect(await table.count()).toBe(0)
  })

  it('ponovno otvaranje ne dira postojeće podatke', async () => {
    db = new PlannerDb(NAME)
    const [first] = await db.categories.toArray()
    await db.categories.update(first.id, { name: 'Preimenovano' })
    await db.dayNotes.put({ date: '2027-01-14', text: 'bilješka', updatedAt: 1 })
    db.close()

    db = new PlannerDb(NAME)
    expect(await db.categories.count()).toBe(7)
    expect((await db.categories.get(first.id))?.name).toBe('Preimenovano')
    expect((await db.dayNotes.get('2027-01-14'))?.text).toBe('bilješka')
  })
})
