import type { PlannerEvent, StudyKind, Task } from '../data/types'
import type { DateStr } from './dates'
import { occurrences, type Occurrence } from './recurrence'

/** Ono što se bira u obrascu: vrsta događaja ili obaveza. */
export type StudyChoice = StudyKind | 'task'

export const STUDY_CHOICES: { value: StudyChoice; name: string; fresh: string; into: string }[] = [
  { value: 'lecture', name: 'Predavanje', fresh: 'Novo predavanje', into: 'predavanje' },
  { value: 'exercise', name: 'Vježbe', fresh: 'Nove vježbe', into: 'vježbe' },
  { value: 'exam', name: 'Ispit', fresh: 'Novi ispit', into: 'ispit' },
  { value: 'task', name: 'Obaveza', fresh: 'Nova obaveza', into: 'obavezu' },
]
export const studyChoice = (choice: StudyChoice) => STUDY_CHOICES.find((c) => c.value === choice)!
export const studyKindName = (kind: StudyKind | undefined) => kind && studyChoice(kind).name

// Veće od svakog datuma i vremena.
const LAST = '~'

/** Uspoređuje popise ključeva; odlučuje prvi koji se razlikuje. */
const compare = (a: string[], b: string[]) => {
  const i = a.findIndex((value, k) => value !== b[k])
  return i < 0 ? 0 : a[i] < b[i] ? -1 : 1
}
const taskKey = (t: Task) => [t.date ?? LAST, t.time ?? LAST]

/**
 * Nezavršene obaveze po datumu, pa su zaostale prve, a one bez datuma zadnje; dovršene
 * od najnovije. `isDone` smije kasniti za podacima, da se kvačica vidi prije premještanja.
 */
export function studyTasks(tasks: Task[], today: DateStr, isDone: (task: Task) => boolean = (t) => !!t.doneDate) {
  const inOrder = [...tasks].sort((a, b) => a.createdAt - b.createdAt)
  const doneKey = (t: Task) => [t.doneDate ?? today, ...taskKey(t)]
  return {
    open: inOrder.filter((t) => !isDone(t)).sort((a, b) => compare(taskKey(a), taskKey(b))),
    done: inOrder.filter(isDone).sort((a, b) => compare(doneKey(b), doneKey(a))),
  }
}

const eventKey = (o: Occurrence) => [o.event.startTime ?? '', o.event.endTime ?? '', o.event.title]

/** Događaji jednog dana po vremenu, cjelodnevni prvi. */
export const studyDay = (events: PlannerEvent[], date: DateStr): Occurrence[] =>
  events.flatMap((e) => occurrences(e, date, date)).sort((a, b) => compare(eventKey(a), eventKey(b)))

/**
 * Ispiti i rokovi: ispiti i jednokratni događaji bez vrste koji još nisu prošli.
 * Predavanja, vježbe i nizovi su samo u rasporedu.
 */
export const upcomingOnce = (events: PlannerEvent[], today: DateStr): Occurrence[] =>
  events
    .filter((e) => !e.recurrence && (!e.studyKind || e.studyKind === 'exam'))
    .flatMap((e) => occurrences(e, today, LATEST))
    .sort((a, b) => compare([a.start, ...eventKey(a)], [b.start, ...eventKey(b)]))

const LATEST = '9999-12-31'
