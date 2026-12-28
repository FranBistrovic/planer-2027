import { useMemo, useRef, type CSSProperties, type MouseEvent } from 'react'
import { useNavigate } from 'react-router'
import type { CategoryLook } from '../../domain/calendar'
import { formatDay, weekdayShort, type DateStr } from '../../domain/dates'
import { softHyphens } from '../../domain/hyphens'
import { studyKindName } from '../../domain/study'
import { toMinutes, toTime } from '../../domain/sleep'
import { shownHours, SHORTEST, type Hours, type Slot } from '../../domain/week'
import { useTime } from '../../ui/useToday'
import { ItemIcon } from '../calendar/ItemIcon'
import { shadeStyle } from './AllDayRow'
import { useLandscape, type Column } from './useColumns'
import { useSlotDrag, type Drag } from './useSlotDrag'

interface Props {
  dates: DateStr[]
  today: DateStr
  slots: Slot[][]
  columns: Column[]
  compact: boolean
  categories: Map<string, CategoryLook>
  onOpen: (slot: Slot) => void
  /** Dodir na prazno mjesto; početak je zaokružen na pola sata. */
  onCreate: (day: number, minutes: number) => void
  onMove: (slot: Slot, days: number, minutes: number) => void
}

/** Najmanja dodirna površina. */
const TOUCH = 44
/** Najmanja širina jedne od preklopljenih stavki. */
const LANE = 52

const visibleLanes = (width: number) => Math.max(2, Math.floor(width / LANE))

/** Satnica: jedna minuta je jedan piksel. */
export function TimeGrid({ dates, today, slots, columns, compact, categories, onOpen, onCreate, onMove }: Props) {
  const grid = useRef<HTMLDivElement>(null)
  const hours = useMemo(() => shownHours(slots.flat()), [slots])
  const { drag, press } = useSlotDrag({ grid, hours, onMove })
  const now = toMinutes(useTime())
  const showNow = now >= hours.first * 60 && now <= hours.last * 60

  function create(event: MouseEvent<HTMLElement>, day: number) {
    if (event.target !== event.currentTarget) return
    const minutes = hours.first * 60 + event.clientY - event.currentTarget.getBoundingClientRect().top
    onCreate(day, Math.max(hours.first * 60, Math.floor(minutes / 30) * 30))
  }

  return (
    <div ref={grid} className="week-row week-grid" style={{ height: (hours.last - hours.first) * 60 }}>
      <div className="week-hours" aria-hidden="true">
        {Array.from({ length: hours.last - hours.first }, (_, i) => <span key={i} style={{ top: i * 60 }}>{hours.first + i}</span>)}
      </div>
      {dates.map((date, day) => (
        <div key={date} data-column={date} className={`week-column ${date === today ? 'is-today' : ''}`} onClick={(e) => create(e, day)}>
          {slots[day].filter((s) => s.lane < visibleLanes(columns[day].width)).map((slot) => (
            <Block
              key={slot.key}
              slot={slot}
              date={date}
              hours={hours}
              width={columns[day].width}
              compact={compact}
              category={categories.get(slot.categoryId)}
              now={date === today && showNow ? now : undefined}
              lifted={drag?.slot.key === slot.key}
              onOpen={() => onOpen(slot)}
              onPress={(e) => { if (slot.first) press.current?.(e, slot, day) }}
            />
          ))}
          <Hidden slots={slots[day]} date={date} hours={hours} width={columns[day].width} />
          {date === today && showNow && (
            <div className="week-now" role="img" aria-label={`Sada je ${toTime(now)}`} style={{ top: now - hours.first * 60 }} />
          )}
          {drag?.day === day && <Ghost drag={drag} date={date} hours={hours} category={categories.get(drag.slot.categoryId)} />}
        </div>
      ))}
    </div>
  )
}

/** Položaj uz dno: kratka stavka pred kraj zadnjeg sata ne smije izaći iz satnice. */
const topOf = (from: number, height: number, { first, last }: Hours) => Math.min(from, last * 60 - height) - first * 60

interface BlockProps {
  slot: Slot
  date: DateStr
  hours: Hours
  width: number
  compact: boolean
  category: CategoryLook | undefined
  /** Minute sadašnjeg vremena, samo na današnjem danu. */
  now: number | undefined
  lifted: boolean
  onOpen: () => void
  onPress: (event: React.PointerEvent) => void
}

function Block({ slot, date, hours, width, compact, category, now, lifted, onOpen, onPress }: BlockProps) {
  const landscape = useLandscape()
  const lanes = Math.min(slot.lanes, visibleLanes(width))
  const task = slot.kind === 'task'
  const full = Math.max(SHORTEST, slot.to - slot.from)
  const box = { top: topOf(slot.from, full, hours) + 1, width: width / lanes - 4, height: full - 2 }
  // Gumb je barem 44x44 i kad je iscrtana stavka manja.
  const side = Math.max(0, TOUCH - box.width) / 2
  const top = Math.max(0, box.top - Math.max(0, TOUCH - box.height) / 2)
  // Vodoravno prema stupcu, da položaj prati okretanje ekrana i prije novog mjerenja.
  const lane = `(${100 / lanes}% - 4px)`
  const touch = {
    left: `calc(${(100 * slot.lane) / lanes}% + 2px - max(0px, ${TOUCH}px - ${lane}) / 2)`,
    top,
    width: `max(${TOUCH}px, ${lane})`,
    height: Math.max(TOUCH, box.height),
  }

  const slim = slot.lanes > 1 && box.width < 67
  const small = box.height < TOUCH
  const line = landscape ? 16 : compact ? 14 : 14.5
  const lines = small
    ? Math.min(slim ? 3 : 2, Math.floor(box.height / (landscape ? 14 : 13)))
    : Math.max(1, Math.min(slim ? 9 : box.width < 73 ? 3 : 2, Math.floor((box.height - 21) / line)))
  const icon = <ItemIcon category={category} task={task} studyKind={slot.studyKind} />
  const kind = studyKindName(slot.studyKind)
  // Naziv vrste dobiva redak samo ako ga naslov ne treba.
  // Stoji na dnu, a dok onuda prolazi crta sadašnjeg vremena ostaje samo sličica.
  const crossed = now !== undefined && now > slot.to - 20 && now < slot.to + 2
  const showKind = kind && !small && !slim && !crossed && (box.height - 21) / line >= lines + 1.1

  return (
    <button
      type="button"
      className={`week-block ${small ? 'is-small' : ''} ${slim ? 'is-slim' : ''} ${slot.done ? 'is-done' : ''} ${lifted ? 'is-lifted' : ''}`}
      style={touch}
      aria-label={[
        `${category?.name ?? ''}: ${slot.title}`, slot.time, kind, task && 'obaveza', slot.done && 'gotovo', formatDay(date),
      ].filter(Boolean).join(', ')}
      onClick={onOpen}
      onPointerDown={onPress}
    >
      <span
        className="week-slab"
        style={{
          ...shadeStyle(category), '--week-lines': lines,
          left: side, right: side, top: box.top - top, height: box.height,
        } as CSSProperties}
      >
        <span className="week-inner">
          {small ? icon : <span className="week-time">{icon}{!slim && slot.first && slot.time?.slice(0, 5)}</span>}
          <span className="week-title">{softHyphens(slot.title)}</span>
          {showKind && <span className="week-kind">{kind}</span>}
        </span>
      </span>
    </button>
  )
}

/** Stavke kojima nema mjesta jedna pokraj druge: "+1" otvara taj dan. */
function Hidden({ slots, date, hours, width }: { slots: Slot[]; date: DateStr; hours: Hours; width: number }) {
  const navigate = useNavigate()
  const lanes = visibleLanes(width)
  const crowded = slots.filter((s) => s.lane >= lanes)
  return [...new Set(crowded.map((s) => s.group))].map((group) => {
    const hidden = crowded.filter((s) => s.group === group)
    // U visokoj stavci stoji uz ikonu, a kratkoj bi prekrila naziv, pa je iznad nje.
    const last = slots.filter((s) => s.group === group && s.lane === lanes - 1)
    const tall = last.find((s) => s.to - s.from >= TOUCH + 2)
    const top = (tall ? tall.from + 3 : last[0].from - 19) - hours.first * 60
    return (
      <button
        key={group}
        type="button"
        className="week-hidden"
        style={{ top: Math.max(0, top - (TOUCH - 18) / 2) }}
        aria-label={`Još ${hidden.length} u isto vrijeme: ${hidden.map((s) => s.title).join(', ')}. Otvori ${formatDay(date)}`}
        onClick={() => navigate(`/dan/${date}`)}
      >
        <span>+{hidden.length}</span>
      </button>
    )
  })
}

/** Stavka pod prstom, s novim danom i vremenom iznad nje. */
function Ghost({ drag: { slot, day, from }, date, hours, category }: { drag: Drag; date: DateStr; hours: Hours; category: CategoryLook | undefined }) {
  const height = Math.min(Math.max(SHORTEST, slot.to - slot.from), hours.last * 60 - from)
  const ends = slot.kind === 'event' && !slot.continues && slot.time!.includes('–')
  return (
    <div
      className="week-ghost"
      data-edge={day === 0 ? 'left' : day === 6 ? 'right' : undefined}
      style={{ ...shadeStyle(category), top: from - hours.first * 60, height }}
    >
      <b role="status">{weekdayShort(date)} {toTime(from)}{ends && `–${toTime((from + slot.to - slot.from) % (24 * 60))}`}</b>
      <span>{softHyphens(slot.title)}</span>
    </div>
  )
}
