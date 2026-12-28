import type { ReactNode } from 'react'
import type { StudyKind } from '../../data/types'
import type { CalendarItem, CategoryLook } from '../../domain/calendar'
import { STUDY_CHOICES } from '../../domain/study'
import { categoryIconName, Icon } from '../../ui/icons'

interface IconProps {
  category: CategoryLook | undefined
  task?: boolean
  /** Predavanje, vježbe i ispit imaju vlastitu sličicu umjesto one kategorije. */
  studyKind?: StudyKind
}

/** Sličica kategorije uz stavku: četvrtasta je događaj, okrugla obaveza. */
export function ItemIcon({ category, task, studyKind }: IconProps) {
  const shade = category?.shade ?? 4
  return (
    <span className={`item-icon ${task ? 'is-task' : ''}`} style={{ background: `var(--n${shade})`, color: `var(--g${shade})` }}>
      <Icon name={studyKind ?? categoryIconName(category?.icon ?? 'star')} className="size-[13px]" />
    </span>
  )
}

/** Objašnjenje oblika sličica i onih vrsta koje se na ekranu pojavljuju. */
export function Legend({ items, children }: { items?: Map<string, CalendarItem[]>; children?: ReactNode }) {
  const used = new Set([...(items?.values() ?? [])].flat().map((i) => i.studyKind))
  return (
    <p className="flex flex-wrap items-center gap-x-[18px] gap-y-1 px-1.5 pt-2 pb-0.5 text-[14px] text-muted">
      <span className="flex items-center gap-1.5"><span className="item-icon is-key"><Icon name="day" className="size-[13px]" /></span>Događaj</span>
      <span className="flex items-center gap-1.5"><span className="item-icon is-task is-key"><Icon name="day" className="size-[13px]" /></span>Obaveza</span>
      {STUDY_CHOICES.map(({ value, name }) => value !== 'task' && used.has(value) && (
        <span key={value} className="flex items-center gap-1.5"><span className="item-icon is-key"><Icon name={value} className="size-[13px]" /></span>{name}</span>
      ))}
      {children}
    </p>
  )
}
