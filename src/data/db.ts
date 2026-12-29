import { Dexie, type Table } from 'dexie'
import { accountPlace, defaultCategories, defaultGoals, defaultMoneyCategories, defaultSettings, shelved, splitGoals, studyCategory, type SettingsV2 } from './defaults'
import type {
  Book, BookPages, Category, Cover, DayNote, Deal, Debt, Drink, Goals, ImportBackup, Medication, MedicationIntake, MedicationPlan, MoneyCategory, MoneyEntry, MoneyPlace, MoneyTransfer, Mood, PlannerEvent, Poster, Repayment, Settings,
  Sleep, Steps, Task, Watched, Wish, WishImage, Workout,
} from './types'

/**
 * Shema baze. Objavljena verzija se više ne mijenja: svaka promjena ide u novi
 * `this.version(n).stores(...)`, po potrebi s `.upgrade(...)`, bez brisanja podataka.
 */
export class PlannerDb extends Dexie {
  declare sleep: Table<Sleep, string>
  declare drinks: Table<Drink, string>
  declare workouts: Table<Workout, string>
  declare dayNotes: Table<DayNote, string>
  declare events: Table<PlannerEvent, string>
  declare categories: Table<Category, string>
  declare tasks: Table<Task, string>
  declare books: Table<Book, string>
  declare covers: Table<Cover, string>
  declare bookPages: Table<BookPages, string>
  declare medications: Table<Medication, string>
  declare medicationPlans: Table<MedicationPlan, [medicationId: string, from: string]>
  declare medicationIntakes: Table<MedicationIntake, string>
  declare steps: Table<Steps, string>
  declare moods: Table<Mood, string>
  declare goals: Table<Goals, string>
  declare wishes: Table<Wish, string>
  declare wishImages: Table<WishImage, string>
  declare moneyEntries: Table<MoneyEntry, string>
  declare moneyCategories: Table<MoneyCategory, string>
  declare watched: Table<Watched, string>
  declare posters: Table<Poster, string>
  declare moneyPlaces: Table<MoneyPlace, string>
  declare moneyTransfers: Table<MoneyTransfer, string>
  declare debts: Table<Debt, string>
  declare repayments: Table<Repayment, string>
  declare deals: Table<Deal, string>
  declare settings: Table<Settings, string>
  declare importBackup: Table<ImportBackup, string>

  constructor(name = 'planer-2027') {
    super(name)
    this.version(1).stores({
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
    // Tablice iz ranijih verzija ostaju kakve jesu.
    this.version(2).stores({
      medications: 'id',
      medicationPlans: '[medicationId+from]',
      medicationIntakes: 'id, date, medicationId',
    })
    this.version(3).stores({
      steps: 'date',
      moods: 'date',
      goals: 'from',
    }).upgrade(async (tx) => {
      const old: SettingsV2 | undefined = await tx.table('settings').get('settings')
      if (!old) return
      const { settings, goals } = splitGoals(old)
      await tx.table('goals').add(goals)
      await tx.table('settings').put(settings)
    })
    this.version(4).stores({}).upgrade(async (tx) => {
      const categories = tx.table('categories')
      await categories.put(studyCategory(await categories.toArray(), Date.now()))
    })
    this.version(5).stores({
      bookPages: 'id, bookId',
    }).upgrade(async (tx) => {
      const books = tx.table('books')
      await books.bulkPut((await books.toArray()).map(shelved))
    })
    this.version(6).stores({
      wishes: 'id',
      wishImages: 'wishId',
    })
    this.version(7).stores({
      moneyEntries: 'id, date, categoryId',
      moneyCategories: 'id',
    }).upgrade(async (tx) => {
      await tx.table('moneyCategories').bulkAdd(defaultMoneyCategories(Date.now()))
    })
    this.version(8).stores({
      watched: 'id',
      posters: 'watchedId',
    })
    this.version(9).stores({
      moneyPlaces: 'id',
      moneyTransfers: 'id',
      debts: 'id',
      repayments: 'id, debtId, categoryId',
      deals: 'id',
    }).upgrade(async (tx) => {
      await tx.table('moneyPlaces').bulkAdd(accountPlace(await tx.table('settings').get('settings')))
    })
    // Samo pri stvaranju baze, u istoj transakciji.
    this.on('populate', (tx) => {
      const now = Date.now()
      tx.table('categories').bulkAdd(defaultCategories(now))
      tx.table('moneyCategories').bulkAdd(defaultMoneyCategories(now))
      tx.table('settings').add(defaultSettings(now))
      tx.table('goals').add(defaultGoals(now))
    })
  }
}

export const db = new PlannerDb()
