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
