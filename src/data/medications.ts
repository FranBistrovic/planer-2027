import { timeNow, today as currentDay, type DateStr } from '../domain/dates'
import { latestPlan, medicationsOn, type Dose } from '../domain/medications'
import { db } from './db'
import { useLive } from './live'
import type { Medication, MedicationIntake, MedicationPlan } from './types'

export type MedicationFields = Pick<Medication, 'name' | 'note'> &
  Pick<MedicationPlan, 'kind' | 'amount' | 'slots' | 'days' | 'start' | 'end'>

/** Dva dodira u ovom razmaku jedno su uzimanje. */
const DOUBLE_TAP_MS = 1500

export async function loadDayMedications(date: DateStr, today: DateStr) {
  const medications = await db.medications.toArray()
  if (!medications.length) return medicationsOn(date, today, [], [], [])
  const plans = await db.medicationPlans.toArray()
  // Svi zapisi trebaju samo lijekovima po potrebi, zbog zadnjeg uzimanja.
  const loose = [...new Set(plans.filter((p) => p.kind === 'asNeeded').map((p) => p.medicationId))]
  const [ofDay, history] = await Promise.all([
    db.medicationIntakes.where({ date }).toArray(),
    db.medicationIntakes.where('medicationId').anyOf(loose).toArray(),
  ])
  const intakes = [...new Map([...ofDay, ...history].map((i) => [i.id, i])).values()]
  return medicationsOn(date, today, medications, plans, intakes)
}

export interface MedicationWithPlan {
  medication: Medication
  /** Zadnji raspored. */
  plan: MedicationPlan
  /** Ima li ijedno upisano uzimanje; tada se može samo arhivirati. */
  hasIntakes: boolean
  /** Raspored je vrijedio i prije današnjeg dana, a ti se dani više ne mijenjaju. */
  hasPast: boolean
}

async function listMedications(today: DateStr): Promise<MedicationWithPlan[]> {
  const [medications, plans, recorded] = await Promise.all([
    db.medications.toArray(),
    db.medicationPlans.toArray(),
    db.medicationIntakes.orderBy('medicationId').uniqueKeys(),
  ])
  return medications
    .map((medication) => {
      const own = plans.filter((p) => p.medicationId === medication.id)
      return {
        medication,
        plan: latestPlan(own)!,
        hasIntakes: recorded.includes(medication.id),
        hasPast: own.some((p) => p.from < today),
      }
    })
    .filter((m) => m.plan)
    .sort((a, b) => a.medication.name.localeCompare(b.medication.name, 'hr'))
}

export const useMedications = (today: DateStr) => useLive(`lijekovi ${today}`, () => listMedications(today))

const plansOf = (id: string) =>
  db.medicationPlans.where('[medicationId+from]').between([id, ''], [id, '\uffff']).toArray()

/** Dodaje lijek ili mijenja postojeći. Raspored se mijenja od danas nadalje. */
export function saveMedication(fields: MedicationFields, id?: string): Promise<string> {
  const { name, note, ...schedule } = fields
  return db.transaction('rw', db.medications, db.medicationPlans, async () => {
    const now = Date.now()
    const today = currentDay()
    const medicationId = id ?? crypto.randomUUID()
    const old = await db.medications.get(medicationId)
    await db.medications.put(compact({ id: medicationId, name, note, createdAt: old?.createdAt ?? now, updatedAt: now }))

    const plans = await plansOf(medicationId)
    // Dok nijedan raniji dan nema raspored, početak smije biti i u prošlosti.
    const hasPast = plans.some((p) => p.from < today)
    const from = hasPast || schedule.kind === 'asNeeded' || schedule.start > today ? today : schedule.start
    await db.medicationPlans.bulkDelete(plans.filter((p) => p.from >= today).map((p) => [medicationId, p.from]))
    await db.medicationPlans.put(
      compact({ ...schedule, medicationId, from, state: latestPlan(plans)?.state ?? 'active', updatedAt: now }),
    )
    return medicationId
  })
}

/** Pauza, arhiva i povratak vrijede od danas; prošli dani i zapisi ostaju. */
export function setMedicationState(id: string, state: MedicationPlan['state']): Promise<void> {
  return db.transaction('rw', db.medicationPlans, async () => {
    const plan = latestPlan(await plansOf(id))
    if (plan) await db.medicationPlans.put({ ...plan, from: currentDay(), state, updatedAt: Date.now() })
  })
}

export interface DeletedMedication {
  medication: Medication
  plans: MedicationPlan[]
}

/** Briše samo lijek bez ijednog zapisa. Vraća obrisano, za poništavanje, ili `undefined` ako zapis postoji. */
export function deleteMedication(id: string): Promise<DeletedMedication | undefined> {
  return db.transaction('rw', db.medications, db.medicationPlans, db.medicationIntakes, async () => {
    const medication = await db.medications.get(id)
    if (!medication || (await db.medicationIntakes.where('medicationId').equals(id).count())) return undefined
    const plans = await plansOf(id)
    await db.medications.delete(id)
    await db.medicationPlans.bulkDelete(plans.map((p) => [id, p.from]))
    return { medication, plans }
  })
}

export function restoreMedication({ medication, plans }: DeletedMedication): Promise<void> {
  return db.transaction('rw', db.medications, db.medicationPlans, async () => {
    const updatedAt = Date.now()
    await db.medications.put({ ...medication, updatedAt })
    await db.medicationPlans.bulkPut(plans.map((p) => ({ ...p, updatedAt })))
  })
}

type Slot = Pick<MedicationIntake, 'medicationId' | 'date' | 'part'>

const slotId = ({ medicationId, date, part }: Slot) => `${medicationId}:${date}:${part}`

/** Najviše jedan zapis po danu i dobu dana: ponovljen dodir ne mijenja postojeći. */
export function markDose({ medication, part, amount }: Dose, date: DateStr): Promise<void> {
  return db.transaction('rw', db.medicationIntakes, async () => {
    const slot = { medicationId: medication.id, date, part }
    if (await db.medicationIntakes.get(slotId(slot))) return
    // Za prošli dan stvarno vrijeme nije poznato, a planirano se nikad ne sprema umjesto njega.
    await addIntake(slot, date === currentDay() ? timeNow() : undefined, amount)
  })
}

/** Uzimanje po potrebi; brzi dvostruki dodir stvara jedan zapis. */
export function recordAsNeeded(medicationId: string, date: DateStr, time: string, amount?: string): Promise<void> {
  return db.transaction('rw', db.medicationIntakes, async () => {
    const now = Date.now()
    const recent = await db.medicationIntakes
      .where({ medicationId })
      .filter((i) => !i.part && i.date === date && Math.abs(now - i.createdAt) < DOUBLE_TAP_MS)
      .count()
    if (!recent) await addIntake({ medicationId, date }, time, amount)
  })
}

function addIntake(slot: Slot, time?: string, amount?: string) {
  const now = Date.now()
  const id = slot.part ? slotId(slot) : crypto.randomUUID()
  return db.medicationIntakes.add(compact({ ...slot, id, time, amount, createdAt: now, updatedAt: now }))
}

/** Upisuje dozu s točno zadanim vremenom ili ispravlja vrijeme postojeće. */
export function setDoseTime(dose: Dose, date: DateStr, time: string | undefined): Promise<void> {
  return db.transaction('rw', db.medicationIntakes, async () => {
    const slot = { medicationId: dose.medication.id, date, part: dose.part }
    if (await db.medicationIntakes.get(slotId(slot))) await setIntakeTime(slotId(slot), time)
    else await addIntake(slot, time, dose.amount)
  })
}

export const setIntakeTime = (id: string, time: string | undefined) =>
  db.medicationIntakes.update(id, { time, updatedAt: Date.now() })

export const deleteIntake = (id: string) => db.medicationIntakes.delete(id)

/** Vraća upravo uklonjen zapis, s istim vremenom. */
export const restoreIntake = (intake: MedicationIntake) =>
  db.medicationIntakes.put({ ...intake, updatedAt: Date.now() })

/** Prazna polja se ne spremaju. */
const compact = <T extends object>(record: T) =>
  Object.fromEntries(Object.entries(record).filter(([, value]) => value !== undefined)) as T
