import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../src/data/db'
import {
  deleteIntake, deleteMedication, loadDayMedications, markDose, recordAsNeeded, restoreIntake, restoreMedication, saveMedication, setDoseTime,
  setIntakeTime, setMedicationState, type MedicationFields,
} from '../src/data/medications'
import { addDays, today, type DateStr } from '../src/domain/dates'
import { describePlan, hasMedications, intakeMoment } from '../src/domain/medications'

const DAY = '2027-01-14' // četvrtak
const YESTERDAY = '2027-01-13'
const TOMORROW = '2027-01-15'

const setNow = (date: DateStr, time = '10:00:00') => vi.setSystemTime(new Date(`${date}T${time}`))

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  setNow(DAY)
  await db.delete()
  await db.open()
})
afterEach(() => { vi.useRealTimers() })

const add = (fields: Partial<MedicationFields> = {}, id?: string) =>
  saveMedication({ name: 'Lijek A', kind: 'scheduled', slots: [{ part: 'morning' }], start: DAY, ...fields }, id)
const load = (date: DateStr) => loadDayMedications(date, today())
const dose = async (date: DateStr) => (await load(date)).parts[0].doses[0]
/** "ujutro Lijek A 08:00", redom kojim se prikazuje. */
const rows = async (date: DateStr) =>
  (await load(date)).parts.flatMap((p) => p.doses.map((d) => [p.part, d.medication.name, d.time].filter(Boolean).join(' ')))

describe('raspored', () => {
  it('bez lijekova nema ni kartice', async () => {
    expect(hasMedications(await load(DAY))).toBe(false)
  })

  it('grupira po dobu dana, a unutar njega po vremenu; bez vremena zadnje', async () => {
    await add({ name: 'Lijek C', slots: [{ part: 'evening' }, { part: 'morning' }] })
    await add({ name: 'Lijek B', slots: [{ part: 'morning', time: '09:30' }] })
    await add({ name: 'Lijek A', slots: [{ part: 'noon' }, { part: 'morning', time: '07:15' }] })
    expect(await rows(DAY)).toEqual([
      'morning Lijek A 07:15', 'morning Lijek B 09:30', 'morning Lijek C', 'noon Lijek A', 'evening Lijek C',
    ])
  })

  it('odabrani dani, početak i kraj, i preko ruba godine', async () => {
    setNow('2026-12-28')
    await add({ days: [0, 4], start: '2026-12-28', end: '2027-01-08' })
    const due: string[] = []
    for (let d = '2026-12-20'; d < '2027-01-20'; d = addDays(d, 1)) if ((await rows(d)).length) due.push(d)
    expect(due).toEqual(['2026-12-28', '2027-01-01', '2027-01-04', '2027-01-08'])
  })

  it('početak u prošlosti vrijedi pri dodavanju, a poslije se prošli dani ne mijenjaju', async () => {
    const id = await add({ start: '2027-01-10', amount: '1 tableta' })
    expect((await dose('2027-01-10')).amount).toBe('1 tableta')
    await add({ start: '2027-01-01', amount: '2 tablete', slots: [{ part: 'evening' }] }, id)
    expect(await rows('2027-01-09')).toEqual([])
    expect(await rows(YESTERDAY)).toEqual(['morning Lijek A'])
    expect((await dose(YESTERDAY)).amount).toBe('1 tableta')
    expect(await rows(DAY)).toEqual(['evening Lijek A'])
    expect((await dose(DAY)).amount).toBe('2 tablete')
  })

  it('više promjena istog dana ostavlja jedan raspored za taj dan', async () => {
    const id = await add()
    setNow(TOMORROW)
    await add({ slots: [{ part: 'noon' }] }, id)
    await add({ slots: [{ part: 'evening' }] }, id)
    expect(await db.medicationPlans.count()).toBe(2)
    expect(await rows(DAY)).toEqual(['morning Lijek A'])
    expect(await rows(TOMORROW)).toEqual(['evening Lijek A'])
  })

  it('dok ne počne, početak se može pomaknuti u oba smjera', async () => {
    const id = await add()
    await add({ start: '2027-01-20' }, id)
    expect(await rows(DAY)).toEqual([])
    await add({ start: '2027-01-12' }, id)
    expect(await rows('2027-01-12')).toEqual(['morning Lijek A'])
    expect(await db.medicationPlans.count()).toBe(1)
  })

  it('pauza i arhiva vrijede od danas, a povijest ostaje', async () => {
    setNow('2027-01-12')
    const id = await add({ start: '2027-01-12' })
    await markDose(await dose('2027-01-12'), '2027-01-12')
    setNow(DAY)
    await setMedicationState(id, 'paused')
    expect(await rows(DAY)).toEqual([])
    expect(await rows(YESTERDAY)).toEqual(['morning Lijek A'])
    setNow('2027-01-16')
    await setMedicationState(id, 'active')
    expect(await rows(TOMORROW)).toEqual([])
    expect(await rows('2027-01-16')).toEqual(['morning Lijek A'])
    setNow('2027-01-18')
    await setMedicationState(id, 'archived')
    expect(await rows('2027-01-18')).toEqual([])
    expect(await rows('2027-01-17')).toEqual(['morning Lijek A'])
    expect((await dose('2027-01-12')).intake).toMatchObject({ time: '10:00' })
  })

  it('uređivanje pauziranog lijeka ne prekida pauzu', async () => {
    const id = await add()
    await setMedicationState(id, 'paused')
    await add({ name: 'Lijek B' }, id)
    expect(await rows(DAY)).toEqual([])
    expect((await db.medications.toArray()).map((m) => m.name)).toEqual(['Lijek B'])
  })
})

describe('uzimanje', () => {
  it('dvostruki i istodobni dodiri stvaraju jedan zapis s prvim vremenom', async () => {
    await add()
    const d = await dose(DAY)
    await Promise.all([markDose(d, DAY), markDose(d, DAY)])
    setNow(DAY, '10:05:00')
    await markDose(d, DAY)
    expect(await db.medicationIntakes.toArray()).toMatchObject([{ date: DAY, part: 'morning', time: '10:00' }])
  })

  it('ispravak, poništavanje i vraćanje', async () => {
    await add({ amount: '1 tableta' })
    await markDose(await dose(DAY), DAY)
    await setDoseTime(await dose(DAY), DAY, '08:20')
    const intake = (await dose(DAY)).intake!
    expect(intake).toMatchObject({ time: '08:20', amount: '1 tableta' })
    await deleteIntake(intake.id)
    expect((await dose(DAY)).intake).toBeUndefined()
    await restoreIntake(intake)
    expect((await dose(DAY)).intake).toMatchObject({ time: '08:20' })
    await setIntakeTime(intake.id, undefined)
    expect((await dose(DAY)).intake).not.toHaveProperty('time')
  })

  it('prošli dan sprema samo uzeto, bez planiranog i trenutačnog vremena', async () => {
    await add({ start: YESTERDAY, slots: [{ part: 'morning', time: '08:00' }, { part: 'evening' }] })
    const { parts } = await load(YESTERDAY)
    for (const p of parts) await markDose(p.doses[0], YESTERDAY)
    const intakes = await db.medicationIntakes.toArray()
    expect(intakes).toHaveLength(2)
    for (const i of intakes) expect(i).not.toHaveProperty('time')
    await setDoseTime(await dose(YESTERDAY), YESTERDAY, '08:25')
    expect((await dose(YESTERDAY)).intake).toMatchObject({ time: '08:25' })
  })

  it('označeno ostaje vidljivo i s tadašnjom količinom nakon promjene istog dana', async () => {
    const id = await add({ amount: '1 tableta' })
    await markDose(await dose(DAY), DAY)
    await add({ amount: '2 tablete', slots: [{ part: 'evening' }] }, id)
    expect(await rows(DAY)).toEqual(['morning Lijek A', 'evening Lijek A'])
    expect((await dose(DAY)).amount).toBe('1 tableta')
    await setMedicationState(id, 'archived')
    expect(await rows(DAY)).toEqual(['morning Lijek A'])
  })
})

describe('brisanje lijeka', () => {
  it('bez zapisa briše lijek i sve njegove rasporede, a može se vratiti', async () => {
    const id = await add({ amount: '1 tableta' })
    const other = await add({ name: 'Lijek B' })
    setNow(TOMORROW)
    await add({ slots: [{ part: 'evening' }] }, id)
    const deleted = (await deleteMedication(id))!
    expect((await db.medications.toArray()).map((m) => m.id)).toEqual([other])
    expect((await db.medicationPlans.toArray()).map((p) => p.medicationId)).toEqual([other])
    await restoreMedication(deleted)
    expect(await rows(DAY)).toEqual(['morning Lijek A', 'morning Lijek B'])
    expect(await rows(TOMORROW)).toEqual(['morning Lijek B', 'evening Lijek A'])
  })

  it('sa zapisom ne briše ništa', async () => {
    const id = await add()
    await markDose(await dose(DAY), DAY)
    expect(await deleteMedication(id)).toBeUndefined()
    expect(await db.medications.count()).toBe(1)
    expect((await dose(DAY)).intake).toBeDefined()
  })
})

describe('po potrebi', () => {
  const addLoose = () => add({ kind: 'asNeeded', slots: [] })
  const item = async (date: DateStr) => (await load(date)).asNeeded[0]

  it('svako uzimanje je zaseban zapis, osim brzog dvostrukog dodira', async () => {
    const id = await addLoose()
    await Promise.all([recordAsNeeded(id, DAY, '10:00'), recordAsNeeded(id, DAY, '10:00')])
    setNow(DAY, '10:00:01')
    await recordAsNeeded(id, DAY, '10:00')
    expect(await db.medicationIntakes.count()).toBe(1)
    setNow(DAY, '14:20:00')
    await recordAsNeeded(id, DAY, '14:20')
    expect((await item(DAY)).intakes.map((i) => i.time)).toEqual(['10:00', '14:20'])
  })

  it('dostupan je i na dan kad nijedan lijek nije u rasporedu', async () => {
    await add({ days: [0] })
    await add({ name: 'Lijek B', kind: 'asNeeded', slots: [] })
    const day = await load(DAY)
    expect(day.parts).toEqual([])
    expect(hasMedications(day)).toBe(true)
    expect(day.asNeeded).toMatchObject([{ medication: { name: 'Lijek B' }, available: true }])
  })

  it('zadnje uzimanje ovisi o datumu i vremenu, ne o redoslijedu upisa', async () => {
    const id = await addLoose()
    expect((await item(DAY)).last).toBeUndefined()
    await recordAsNeeded(id, YESTERDAY, '21:00')
    setNow(DAY, '10:01:00')
    await recordAsNeeded(id, YESTERDAY, '08:00')
    const { last, intakes } = await item(DAY)
    expect(intakes).toEqual([])
    expect(last).toMatchObject({ date: YESTERDAY, time: '21:00' })
    expect(intakeMoment(last!, DAY)).toBe('jučer u 21:00')
    expect(intakeMoment(last!, YESTERDAY)).toBe('danas u 21:00')
    expect(intakeMoment(last!, '2027-02-01')).toBe('13. 1. u 21:00')
  })

  it('može se upisati i za dan prije dodavanja, ali ne i za budući', async () => {
    await addLoose()
    expect(await item('2027-01-02')).toMatchObject({ available: true })
    expect(await item(TOMORROW)).toBeUndefined()
  })

  it('nakon arhiviranja zapisi ostaju na svojim danima', async () => {
    const id = await addLoose()
    await recordAsNeeded(id, DAY, '10:00')
    await setMedicationState(id, 'archived')
    expect(await item(DAY)).toMatchObject({ available: false, intakes: [{ time: '10:00' }] })
    expect(await item(TOMORROW)).toBeUndefined()
  })
})

it('opis rasporeda', () => {
  const plan = { medicationId: 'a', from: DAY, state: 'active', updatedAt: 1, start: DAY } as const
  expect(describePlan({ ...plan, kind: 'asNeeded', slots: [] }, DAY)).toBe('po potrebi')
  expect(describePlan({
    ...plan, kind: 'scheduled', amount: '1 tableta', start: '2027-01-20', end: '2028-01-05', days: [0, 2],
    slots: [{ part: 'morning', time: '08:00' }, { part: 'evening' }],
  }, DAY)).toBe('1 tableta · ujutro u 08:00, navečer · pon, sri · od 20. 1. · do 5. 1. 2028.')
})
