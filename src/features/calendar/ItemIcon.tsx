import type { ReactNode } from 'react'
import type { CategoryLook } from '../../domain/calendar'
import { categoryIconName, Icon } from '../../ui/icons'

/** Sličica kategorije uz stavku: četvrtasta je događaj, okrugla obaveza. */
export function ItemIcon({ category, task }: { category: CategoryLook | undefined; task: boolean }) {
  const shade = category?.shade ?? 4
  return (
    <span className={`item-icon ${task ? 'is-task' : ''}`} style={{ background: `var(--n${shade})`, color: `var(--g${shade})` }}>
      <Icon name={categoryIconName(category?.icon ?? 'star')} className="size-[13px]" />
    </span>
  )
}

/** Objašnjenje oblika sličica. */
export function Legend({ children }: { children?: ReactNode }) {
  return (
    <p className="flex flex-wrap items-center gap-x-[18px] gap-y-1 px-1.5 pt-2 pb-0.5 text-[14px] text-muted">
      <span className="flex items-center gap-1.5"><span className="item-icon is-key"><Icon name="day" className="size-[13px]" /></span>Događaj</span>
      <span className="flex items-center gap-1.5"><span className="item-icon is-task is-key"><Icon name="day" className="size-[13px]" /></span>Obaveza</span>
      {children}
    </p>
  )
}
