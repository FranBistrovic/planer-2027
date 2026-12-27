import { Dexie, type Table } from 'dexie'
import { defaultCategories, defaultSettings } from './defaults'
import type {
  Book, Category, Cover, DayNote, Drink, ImportBackup, Medication, MedicationIntake, MedicationPlan, PlannerEvent, Settings, Sleep, Task, Workout,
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
  declare medications: Table<Medication, string>
  declare medicationPlans: Table<MedicationPlan, [medicationId: string, from: string]>
  declare medicationIntakes: Table<MedicationIntake, string>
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
    // Samo pri stvaranju baze, u istoj transakciji.
    this.on('populate', (tx) => {
      const now = Date.now()
      tx.table('categories').bulkAdd(defaultCategories(now))
      tx.table('settings').add(defaultSettings(now))
    })
  }
}

export const db = new PlannerDb()
