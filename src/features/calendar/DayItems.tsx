import type { CalendarItem, CategoryLook } from '../../domain/calendar'
import { studyKindName } from '../../domain/study'
import { ItemIcon } from './ItemIcon'

/** Stavke jednog dana, svaka u svojem retku. */
export function DayItems({ items, categories, onOpen }: { items: CalendarItem[]; categories: Map<string, CategoryLook>; onOpen: (item: CalendarItem) => void }) {
  return (
    <ul className="divide-y divide-hair">
      {items.map((item) => {
        const category = categories.get(item.categoryId)
        return (
          <li key={item.key}>
            <button type="button" className={`day-item ${item.done ? 'is-done' : ''}`} onClick={() => onOpen(item)}>
              <ItemIcon category={category} task={item.kind === 'task'} studyKind={item.studyKind} />
              <span className="min-w-0 flex-1">
                <span className="day-item-title">{item.title}</span>
                <span className="block text-[13.5px] text-muted">
                  {[category?.name, studyKindName(item.studyKind), item.kind === 'task' && 'obaveza', item.done && 'gotovo'].filter(Boolean).join(', ')}
                </span>
              </span>
              <span className="text-[14.5px] text-muted tabular-nums">{item.time ?? (item.kind === 'task' ? '' : item.kind === 'deal' ? 'rok' : 'cijeli dan')}</span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
