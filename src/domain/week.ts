import type { Drink, Goals, MedicationIntake, MedicationPlan, Medication, PlannerEvent, Sleep, Task, Workout } from '../data/types'
import type { CalendarItem } from './calendar'
import { addDays, diffDays, type DateStr } from './dates'
import { medicationsOn } from './medications'
import { goalsOn, type GoalValues } from './orchard'
import { occurrenceKey, occurrences } from './recurrence'
import { sleepMinutes, toMinutes, toTime } from './sleep'

const DAY = 24 * 60
/** Kraće stavke i one bez završetka crtaju se kao pola sata, da se mogu pročitati i dodirnuti. */
export const SHORTEST = 30

export const weekDates = (monday: DateStr) => Array.from({ length: 7 }, (_, i) => addDays(monday, i))

/** Dio stavke koji pripada jednom danu satnice; vremena su minute od ponoći. */
export interface Slot extends CalendarItem {
  from: number
  to: number
  /** Dan na kojem stavka počinje. Nastavak preko ponoći ne može se premještati. */
  first: boolean
  /** Nastavlja se i sljedeći dan. */
  continues: boolean
  /** Mjesto među stavkama koje se preklapaju, i ukupan broj mjesta. */
  lane: number
  lanes: number
  /** Redni broj skupine preklopljenih stavki tog dana. */
  group: number
}

const shownEnd = (slot: Pick<Slot, 'from' | 'to'>) => Math.max(slot.to, slot.from + SHORTEST)

/** Preklopljene stavke dobivaju mjesta jednu pokraj druge. */
function assignLanes(slots: Slot[]): Slot[] {
  slots.sort((a, b) => a.from - b.from || b.to - a.to)
  let group: Slot[] = []
  let ends: number[] = []
  let index = -1
  for (const slot of slots) {
    if (!group.length || slot.from >= Math.max(...ends)) {
      group = []
      ends = []
      index++
    }
    const free = ends.findIndex((end) => end <= slot.from)
    slot.lane = free < 0 ? ends.length : free
    slot.group = index
    ends[slot.lane] = shownEnd(slot)
    group.push(slot)
    for (const other of group) other.lanes = ends.length
  }
  return slots
}

/** Događaji i obaveze s vremenom po danima tjedna. */
export function weekSlots(events: PlannerEvent[], tasks: Task[], monday: DateStr): Slot[][] {
  const dates = weekDates(monday)
  const days: Slot[][] = dates.map(() => [])
  const add = (day: number, slot: Omit<Slot, 'lane' | 'lanes' | 'group'>) => days[day].push({ ...slot, lane: 0, lanes: 1, group: 0 })

  for (const event of events) {
    if (!event.startTime) continue
    const start = toMinutes(event.startTime)
    for (const o of occurrences(event, dates[0], dates[6])) {
      dates.forEach((date, day) => {
        if (date < o.start || date > o.end) return
        const first = date === o.start
        const last = date === o.end
        const from = first ? start : 0
        const end = !last ? DAY : event.endTime ? toMinutes(event.endTime) : first ? start + SHORTEST : DAY
        // Završetak točno u ponoć nema dio u sljedećem danu.
        if (end <= from && !first) return
        add(day, {
          key: occurrenceKey(o), kind: 'event', title: event.title, categoryId: event.categoryId, studyKind: event.studyKind, done: false,
          time: event.endTime ? `${event.startTime}–${event.endTime}` : event.startTime,
          from, to: Math.min(DAY, end > from ? end : from + SHORTEST), first, continues: !last,
        })
      })
    }
  }
  for (const task of tasks) {
    const day = task.date && task.time ? dates.indexOf(task.date) : -1
    if (day < 0) continue
    const from = toMinutes(task.time!)
    add(day, {
      key: task.id, kind: 'task', title: task.title, categoryId: task.categoryId, time: task.time, done: !!task.doneDate,
      from, to: Math.min(DAY, from + SHORTEST), first: true, continues: false,
    })
  }
  return days.map(assignLanes)
}

export interface Hours {
  first: number
  last: number
}

/** Prikazani sati: 7 do 21, a šire samo ako nešto počinje ranije ili završava kasnije. */
export function shownHours(slots: Slot[]): Hours {
  return {
    first: Math.min(7, ...slots.map((s) => Math.floor(s.from / 60))),
    last: Math.min(24, Math.max(21, ...slots.map((s) => Math.ceil(shownEnd(s) / 60)))),
  }
}

/** Novi početak na mreži od 15 minuta, tako da stavka ostane unutar prikazanih sati. */
export function snapStart(minutes: number, slot: Pick<Slot, 'from' | 'to' | 'continues'>, { first, last }: Hours): number {
  // Ono što prelazi ponoć smije početi i kasnije, pa se ograničava samo početak.
  const length = slot.continues ? 15 : slot.to - slot.from
  const latest = Math.floor((last * 60 - length) / 15) * 15
  return Math.max(first * 60, Math.min(latest, Math.round(minutes / 15) * 15))
}

type Position = Pick<PlannerEvent, 'date' | 'endDate' | 'startTime' | 'endTime'>

function shift(date: DateStr, time: string, days: number, minutes: number): [DateStr, string] {
  const total = toMinutes(time) + minutes
  const carry = Math.floor(total / DAY)
  return [addDays(date, days + carry), toTime(total - carry * DAY)]
}

/** Pojavljivanje koje počinje na dan `start`, pomaknuto uz isto trajanje. */
export function movedPosition(event: Position, start: DateStr, days: number, minutes: number): Position {
  const length = event.endDate ? diffDays(event.date, event.endDate) : 0
  const [date, startTime] = shift(start, event.startTime!, days, minutes)
  if (!event.endTime) return { date, startTime, endDate: length ? addDays(date, length) : undefined, endTime: undefined }
  const [endDate, endTime] = shift(addDays(start, length), event.endTime, days, minutes)
  return { date, startTime, endDate: endDate > date ? endDate : undefined, endTime }
}

export interface WeekRecords {
  monday: DateStr
  sleep: Sleep[]
  drinks: Drink[]
  workouts: Workout[]
  goals: Goals[]
  medications: Medication[]
  plans: MedicationPlan[]
  intakes: MedicationIntake[]
}

export interface WeekDay {
  date: DateStr
  /** Minute i mililitri postoje samo ako za dan ima unosa. */
  sleep?: number
  water?: number
  /** Samo zapisani treninzi; planirani se ne broje. */
  workouts: Workout[]
  taken: number
  /** Uzimanja iz rasporeda bez oznake. Za buduće dane uvijek 0. */
  unmarked: number
  goals: GoalValues
}

export function summarizeDays(records: WeekRecords, today: DateStr): WeekDay[] {
  return weekDates(records.monday).map((date) => {
    const night = records.sleep.find((s) => s.date === date)
    const drinks = records.drinks.filter((d) => d.date === date)
    const { parts, asNeeded } = medicationsOn(date, today, records.medications, records.plans, records.intakes)
    const doses = parts.flatMap((p) => p.doses)
    const marked = doses.filter((d) => d.intake).length
    return {
      date,
      sleep: night && sleepMinutes(toMinutes(night.bedTime), toMinutes(night.wakeTime)),
      water: drinks.length ? drinks.reduce((sum, d) => sum + d.ml, 0) : undefined,
      workouts: records.workouts.filter((w) => w.date === date).sort((a, b) => a.createdAt - b.createdAt),
      taken: marked + asNeeded.reduce((sum, m) => sum + m.intakes.length, 0),
      unmarked: date <= today ? doses.length - marked : 0,
      goals: goalsOn(records.goals, date),
    }
  })
}

/** Prosjek samo iz dana s unosom. */
export function average(values: (number | undefined)[]): { value?: number; days: number } {
  const entered = values.filter((v) => v !== undefined)
  return {
    value: entered.length ? Math.round(entered.reduce((a, b) => a + b, 0) / entered.length) : undefined,
    days: entered.length,
  }
}
