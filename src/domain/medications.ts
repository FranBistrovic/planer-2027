import type { DayPart, Medication, MedicationIntake, MedicationPlan } from '../data/types'
import { addDays, formatShort, weekdayIndex, type DateStr } from './dates'

export const DAY_PARTS: [part: DayPart, label: string][] = [
  ['morning', 'Ujutro'], ['noon', 'Podne'], ['afternoon', 'Popodne'], ['evening', 'Navečer'],
]
export const WEEKDAYS_SHORT = ['Pon', 'Uto', 'Sri', 'Čet', 'Pet', 'Sub', 'Ned']

export const partLabel = (part: DayPart) => DAY_PARTS.find(([p]) => p === part)![1]

/** Jedno uzimanje iz rasporeda; bez `intake` nije označeno. */
export interface Dose {
  medication: Medication
  part: DayPart
  /** Planirano vrijeme. */
  time?: string
  amount?: string
  intake?: MedicationIntake
}

export interface AsNeeded {
  medication: Medication
  amount?: string
  /** Može li se za taj dan upisati uzimanje; inače su prikazani samo već upisani zapisi. */
  available: boolean
  intakes: MedicationIntake[]
  /** Zadnje uzimanje uopće, ne samo prikazanog dana. */
  last?: MedicationIntake
}

export interface DayMedications {
  parts: { part: DayPart; doses: Dose[] }[]
  asNeeded: AsNeeded[]
}

export const hasMedications = (day: DayMedications) => day.parts.length > 0 || day.asNeeded.length > 0

const byFrom = (a: MedicationPlan, b: MedicationPlan) => (a.from < b.from ? -1 : 1)

/** Raspored koji je za jedan lijek vrijedio na zadani dan. */
export function planOn(plans: MedicationPlan[], date: DateStr): MedicationPlan | undefined {
  const sorted = [...plans].sort(byFrom)
  const plan = sorted.findLast((p) => p.from <= date)
  if (plan) return plan
  // "Po potrebi" nema početak, pa se ranije uzimanje može upisati i naknadno.
  const first = sorted[0]
  return first?.kind === 'asNeeded' && first.state === 'active' ? first : undefined
}

export const latestPlan = (plans: MedicationPlan[]) => [...plans].sort(byFrom).at(-1)

const isDue = (plan: MedicationPlan, date: DateStr) =>
  plan.state === 'active' &&
  plan.kind === 'scheduled' &&
  plan.start <= date &&
  (!plan.end || date <= plan.end) &&
  (!plan.days || plan.days.includes(weekdayIndex(date)))

const LAST = '~'
const byTime = (a: { time?: string }, b: { time?: string }) => {
  const [x, y] = [a.time ?? LAST, b.time ?? LAST]
  return x < y ? -1 : x > y ? 1 : 0
}
const byName = (a: { medication: Medication }, b: { medication: Medication }) =>
  a.medication.name.localeCompare(b.medication.name, 'hr')

export function lastIntake(intakes: MedicationIntake[]): MedicationIntake | undefined {
  return intakes.reduce<MedicationIntake | undefined>(
    (last, i) => (!last || i.date > last.date || (i.date === last.date && (i.time ?? '') >= (last.time ?? '')) ? i : last),
    undefined,
  )
}

/**
 * Lijekovi za jedan dan. Upisano uzimanje vidi se uvijek, i kad lijek tog dana
 * više nije u rasporedu. `intakes` su svi zapisi tih lijekova, ne samo tog dana.
 */
export function medicationsOn(
  date: DateStr,
  today: DateStr,
  medications: Medication[],
  plans: MedicationPlan[],
  intakes: MedicationIntake[],
): DayMedications {
  const doses: Dose[] = []
  const asNeeded: AsNeeded[] = []
  for (const medication of medications) {
    const plan = planOn(plans.filter((p) => p.medicationId === medication.id), date)
    const own = intakes.filter((i) => i.medicationId === medication.id)
    const taken = own.filter((i) => i.date === date)

    const slots = plan && isDue(plan, date) ? plan.slots : []
    for (const { part, time } of slots) {
      const intake = taken.find((i) => i.part === part)
      doses.push({ medication, part, time, amount: intake ? intake.amount : plan!.amount, intake })
    }
    for (const intake of taken) {
      if (intake.part && !slots.some((s) => s.part === intake.part)) {
        doses.push({ medication, part: intake.part, amount: intake.amount, intake })
      }
    }

    const available = date <= today && plan?.kind === 'asNeeded' && plan.state === 'active'
    const loose = taken.filter((i) => !i.part).sort(byTime)
    if (available || loose.length) {
      asNeeded.push({
        medication,
        amount: plan?.amount,
        available,
        intakes: loose,
        last: lastIntake(own.filter((i) => !i.part)),
      })
    }
  }
  return {
    parts: DAY_PARTS
      .map(([part]) => ({ part, doses: doses.filter((d) => d.part === part).sort((a, b) => byTime(a, b) || byName(a, b)) }))
      .filter((p) => p.doses.length),
    asNeeded: asNeeded.sort(byName),
  }
}

/** "danas u 14:20", "jučer u 21:00" ili "3. 1. u 08:15". */
export function intakeMoment({ date, time }: MedicationIntake, today: DateStr): string {
  const day = date === today ? 'danas' : date === addDays(today, -1) ? 'jučer' : formatShort(date, today)
  return time ? `${day} u ${time}` : day
}

/** Kratak opis rasporeda za popis u Postavkama. */
export function describePlan(plan: MedicationPlan, today: DateStr): string {
  const schedule = plan.kind === 'asNeeded'
    ? ['po potrebi']
    : [
        plan.slots.map((s) => partLabel(s.part).toLowerCase() + (s.time ? ` u ${s.time}` : '')).join(', '),
        plan.days ? plan.days.map((d) => WEEKDAYS_SHORT[d].toLowerCase()).join(', ') : 'svaki dan',
        plan.start > today && `od ${formatShort(plan.start, today)}`,
        plan.end && `do ${formatShort(plan.end, today)}`,
      ]
  return [plan.amount, ...schedule].filter(Boolean).join(' · ')
}
