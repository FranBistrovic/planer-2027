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
      steps: 'date',
      moods: 'date',
      goals: 'from',
      bookPages: 'id, bookId',
      wishes: 'id',
      wishImages: 'wishId',
      moneyEntries: 'id, date, categoryId',
      moneyCategories: 'id',
      watched: 'id',
      posters: 'watchedId',
      moneyPlaces: 'id',
      moneyTransfers: 'id',
      debts: 'id',
      repayments: 'id, debtId, categoryId',
      deals: 'id',
    })
  })

  it('nova baza dobiva samo početne kategorije, ciljeve i postavke, bez imena', async () => {
    db = new PlannerDb(NAME)
    const categories = (await db.categories.toArray()).sort((a, b) => a.order - b.order)
    expect(categories.map((c) => c.name)).toEqual(['Faks', 'Posao', 'Bookclub', 'Zabava', 'Trening', 'Rođendan', 'Liječnik'])
    expect(categories.filter((c) => c.isTraining).map((c) => c.name)).toEqual(['Trening'])
    expect(categories.filter((c) => c.isStudy).map((c) => c.name)).toEqual(['Faks'])
    for (const c of categories) expect(categoryIconName(c.icon)).toBe(c.icon)

    const settings = await db.settings.toArray()
    expect(settings).toHaveLength(1)
    expect(settings[0]).toMatchObject({ theme: 'sustav', reduceTransparency: false })
    expect(settings[0].name).toBeUndefined()
    expect(settings[0]).not.toHaveProperty('sleepGoalMin')
    expect(await db.goals.toArray()).toMatchObject([{ from: '0001-01-01', sleepGoalMin: 480, waterGoalMl: 2000, stepGoal: 10_000 }])

    for (const table of db.tables) {
      if (!['categories', 'settings', 'goals', 'moneyCategories'].includes(table.name)) expect(await table.count()).toBe(0)
    }
  })

  it.each([1, 2, 3, 4, 5, 6, 7, 8])('prijelaz s objavljene verzije %i čuva svaki zapis', async (version) => {
    // Doslovne sheme objavljenih verzija; ne smiju se mijenjati zajedno s kodom.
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
    if (version >= 2) {
      old.version(2).stores({
        medications: 'id',
        medicationPlans: '[medicationId+from]',
        medicationIntakes: 'id, date, medicationId',
      })
    }
    if (version >= 3) {
      old.version(3).stores({
        steps: 'date',
        moods: 'date',
        goals: 'from',
      })
    }
    if (version >= 4) old.version(4).stores({})
    if (version >= 5) old.version(5).stores({ bookPages: 'id, bookId' })
    if (version >= 6) old.version(6).stores({ wishes: 'id', wishImages: 'wishId' })
    if (version >= 7) old.version(7).stores({ moneyEntries: 'id, date, categoryId', moneyCategories: 'id' })
    if (version >= 8) old.version(8).stores({ watched: 'id', posters: 'watchedId' })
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
    if (version >= 2) {
      Object.assign(records, {
        medications: { id: 'm', name: 'Lijek A', createdAt: 1, updatedAt: 1 },
        medicationPlans: { medicationId: 'm', from: date, state: 'active', kind: 'scheduled', slots: [{ part: 'morning' }], start: date, updatedAt: 1 },
        medicationIntakes: { id: 'i', medicationId: 'm', date, part: 'morning', time: '08:00', createdAt: 1, updatedAt: 1 },
      })
    }
    if (version >= 3) {
      Object.assign(records, {
        settings: { id: 'settings', name: 'x', theme: 'tamna', reduceTransparency: true, firstUsedAt: 1, updatedAt: 1 },
        steps: { date, count: 9000, updatedAt: 1 },
        moods: { date, score: 4, text: 'r', updatedAt: 1 },
        goals: { from: '0001-01-01', sleepGoalMin: 450, waterGoalMl: 1800, stepGoal: 10_000, updatedAt: 1 },
      })
    }
    if (version >= 5) {
      Object.assign(records, {
        books: { id: 'b', title: 'b', status: 'reading', totalPages: 90, coverShade: 1, quotes: ['c'], createdAt: 1, updatedAt: 1 },
        bookPages: { id: 'p', bookId: 'b', date, pages: 40, createdAt: 1, updatedAt: 1 },
      })
    }
    if (version >= 6) {
      Object.assign(records, {
        wishes: { id: 'z', kind: 'thing', title: 'z', url: 'https://example.com/', priceCents: 1250, shade: 3, createdAt: 1, updatedAt: 1 },
        wishImages: { wishId: 'z', data: new Uint8Array([4, 5]).buffer, mime: 'image/jpeg', updatedAt: 1 },
      })
    }
    if (version >= 7) {
      Object.assign(records, {
        moneyEntries: { id: 'n', kind: 'expense', amountCents: 1250, date, categoryId: 'nk', createdAt: 1, updatedAt: 1 },
        moneyCategories: { id: 'nk', name: 'Vlastita', kind: 'expense', icon: 'star', shade: 2, order: 0, updatedAt: 1 },
      })
    }
    if (version >= 8) {
      Object.assign(records, {
        settings: { ...records.settings, accountBaseCents: -4211 },
        watched: { id: 'g', kind: 'film', title: 'g', shade: 1, createdAt: 1, updatedAt: 1 },
        posters: { watchedId: 'g', data: new Uint8Array([6]).buffer, mime: 'image/jpeg', updatedAt: 1 },
      })
    }
    // Verzija 4 već ima označenu kategoriju Faks.
    const marked = { id: 'f', name: 'Faks', shade: 1, icon: 'cap', order: 1, isTraining: false, isStudy: true, updatedAt: 1 }
    await old.open()
    expect(old.tables.map((t) => t.name).sort()).toEqual(Object.keys(records).sort())
    for (const [table, record] of Object.entries(records)) await old.table(table).add(record)
    if (version >= 4) await old.table('categories').add(marked)
    old.close()

    db = new PlannerDb(NAME)
    await db.open()
    expect(db.verno).toBe(9)
    // Ciljevi samo mijenjaju mjesto: vlastite vrijednosti ostaju iste i vrijede za sve dotadašnje dane.
    records.settings = { id: 'settings', name: 'x', theme: 'tamna', reduceTransparency: true, firstUsedAt: 1, updatedAt: 1, ...(version >= 8 && { accountBaseCents: -4211 }) }
    // Stanje računa prelazi na mjesto Račun, a unosi se ne mijenjaju.
    if (version >= 8) records.moneyPlaces = { id: 'account', baseCents: -4211, updatedAt: 1 }
    records.goals = { from: '0001-01-01', sleepGoalMin: 450, waterGoalMl: 1800, stepGoal: 10_000, updatedAt: 1 }
    // Knjige bez stanja, iz verzija prije 5, sve su bile na polici.
    if (version < 5) records.books = { ...records.books, status: 'read' }
    // Bez kategorije Faks stvara se nova, na kraju popisa.
    const [own, study, ...rest] = (await db.categories.toArray()).sort((a, b) => a.order - b.order)
    expect([own, rest]).toEqual([records.categories, []])
    expect(study).toMatchObject({ name: 'Faks', icon: 'cap', order: 1, isStudy: true, isTraining: false })
    if (version >= 4) expect(study).toEqual(marked)
    // Kategorije novca stvara migracija na 7; u kasnijoj verziji ostaju kakve jesu.
    if (version >= 7) expect(await db.moneyCategories.toArray()).toEqual([records.moneyCategories])
    else expect(await db.moneyCategories.count()).toBe(12)
    for (const { name } of db.tables.filter((t) => !['categories', 'moneyCategories'].includes(t.name))) expect(await db.table(name).toArray(), name).toEqual(records[name] ? [records[name]] : [])
  })

  it('prijelaz na verziju 4 označava samo prvu kategoriju Faks, a ostalo ne mijenja', async () => {
    const old = new Dexie(NAME)
    old.version(3).stores({ categories: 'id', settings: 'id', goals: 'from', books: 'id, finishedDate' })
    const category = (id: string, name: string, order: number) => ({ id, name, shade: 1, icon: 'cap', order, isTraining: false, updatedAt: 1 })
    const all = [category('a', 'Posao', 0), category('b', 'Faks', 5), category('c', 'Faks', 2)]
    await old.table('categories').bulkAdd(all)
    old.close()
    db = new PlannerDb(NAME)
    expect(await db.categories.toArray()).toEqual([all[0], all[1], { ...all[2], isStudy: true }])
  })

  it('ponovno otvaranje ne dira postojeće podatke', async () => {
    db = new PlannerDb(NAME)
    const [first] = await db.categories.toArray()
    await db.categories.update(first.id, { name: 'Preimenovano' })
    await db.dayNotes.put({ date: '2027-01-14', text: 'bilješka', updatedAt: 1 })
    db.close()

    db = new PlannerDb(NAME)
    expect(await db.categories.count()).toBe(7)
    expect(await db.moneyCategories.count()).toBe(12)
    expect((await db.categories.get(first.id))?.name).toBe('Preimenovano')
    expect((await db.dayNotes.get('2027-01-14'))?.text).toBe('bilješka')
  })
})
