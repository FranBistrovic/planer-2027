import { createBackup, markBackedUp } from '../data/backup'
import type { Timestamp } from '../data/types'
import { toDateStr } from '../domain/dates'
import { saveFile, type SaveResult } from './saveFile'

/** Pripremljena datoteka vrijedi kratko, da se kasnije ne spremi zastarjela kopija. */
const PREPARED_MS = 60_000

let prepared: { file: File; exportedAt: Timestamp } | undefined

/** Nakon zamjene podataka pripremljena kopija više nije sadašnje stanje. */
export const forgetPrepared = () => { prepared = undefined }

async function prepare() {
  const { json, exportedAt } = await createBackup()
  const now = new Date(exportedAt)
  const time = now.toTimeString().slice(0, 5).replace(':', '-')
  return { file: new File([json], `planer-2027-kopija-${toDateStr(now)}-${time}.json`, { type: 'application/json' }), exportedAt }
}

/** Sprema kopiju u datoteku. Nakon `blocked` sljedeći poziv koristi već pripremljenu. */
export async function saveBackup(): Promise<SaveResult> {
  const ready = prepared && Date.now() - prepared.exportedAt < PREPARED_MS ? prepared : await prepare()
  forgetPrepared()
  const result = await saveFile(ready.file)
  if (result === 'blocked') prepared = ready
  if (result === 'saved') await markBackedUp(ready.exportedAt)
  return result
}
