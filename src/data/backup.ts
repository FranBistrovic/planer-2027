import { BACKUP_VERSION, parseBackup, serializeBackup, upgradeData, type Backup, type TableData } from './backupFormat'
import { db } from './db'
import { flushNotes } from './notes'
import type { Settings, Timestamp } from './types'

/** Popis dolazi iz same baze, pa nijedna tablica ne može tiho izostati iz kopije. */
const dataTables = () => db.tables.filter((t) => t.name !== 'importBackup')

/** Poziva se unutar transakcije, da su sve tablice iz istog trenutka. */
async function readAll(): Promise<TableData> {
  const tables = dataTables()
  const records = await Promise.all(tables.map((t) => t.toArray()))
  return Object.fromEntries(tables.map((t, i) => [t.name, records[i]]))
}

/** Prazni i puni sve tablice. Poziva se unutar transakcije, pa greška vraća prijašnje stanje. */
async function replaceAll(data: TableData) {
  for (const table of dataTables()) {
    await table.clear()
    await table.bulkAdd(data[table.name])
  }
}

export interface BackupFile {
  json: string
  exportedAt: Timestamp
}

/** Priprema kopiju. Datum zadnje kopije mijenja tek `markBackedUp`, kad je datoteka stvarno spremljena. */
export async function createBackup(): Promise<BackupFile> {
  await flushNotes()
  const data = await db.transaction('r', db.tables, readAll)
  const exportedAt = Date.now()
  // Vraćeni planer zna da mu je zadnja kopija upravo ova.
  data.settings = data.settings.map((s) => ({ ...s, lastBackupAt: exportedAt }))
  const json = serializeBackup({ schemaVersion: BACKUP_VERSION, exportedAt, data })
  // Bolje da izvoz odmah javi grešku nego da se kopija jednom ne može vratiti.
  if (!parseBackup(json).ok) throw new Error('Izrađena kopija nije ispravna')
  return { json, exportedAt }
}

export const markBackedUp = (exportedAt: Timestamp) =>
  db.settings.update('settings', { lastBackupAt: exportedAt } satisfies Partial<Settings>)

/** Broj zapisa bez retka postavki. */
export const countRecords = (data: TableData) =>
  Object.entries(data).reduce((sum, [table, records]) => sum + (table === 'settings' ? 0 : records.length), 0)

/** Sprema sadašnje stanje i zamjenjuje ga kopijom, sve u jednoj transakciji. */
export async function importBackup({ data }: Backup): Promise<void> {
  // Nespremljena bilješka mora ući u stanje prije uvoza, a ne u uvezene podatke.
  await flushNotes()
  await db.transaction('rw', db.tables, async () => {
    const now = Date.now()
    await db.importBackup.put({
      id: 'importBackup', createdAt: now, schemaVersion: BACKUP_VERSION, data: await readAll(), updatedAt: now,
    })
    await replaceAll(data)
  })
}

/** Vraća stanje prije zadnjeg uvoza. Ono ostaje spremljeno do sljedećeg uvoza. */
export async function restoreBeforeImport(): Promise<void> {
  await flushNotes()
  await db.transaction('rw', db.tables, async () => {
    const before = await db.importBackup.get('importBackup')
    if (!before) throw new Error('Nema stanja prije uvoza')
    await replaceAll(upgradeData(before.data as TableData, before.schemaVersion))
  })
}
