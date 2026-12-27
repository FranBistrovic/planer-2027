import type { PlannerEvent } from '../../data/types'
import { formatDay, formatShort, type DateStr } from '../../domain/dates'
import { frequencyName } from '../../domain/events'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'

export interface Move {
  event: PlannerEvent
  start: DateStr
  /** Novi dan i vrijeme ovog pojavljivanja. */
  date: DateStr
  time: string
  /** Obrisani dani koje bi premještanje cijelog niza vratilo. */
  returning: DateStr[]
  one: () => void
  all: () => void
}

/** Pitanje nakon povlačenja događaja koji se ponavlja. */
export function MoveDialog({ move, today, onClose }: { move: Move | undefined; today: DateStr; onClose: () => void }) {
  return (
    <Dialog open={!!move} title="Premjestiti događaj?" onClose={onClose}>
      {move && (
        <div className="grid gap-2">
          <p className="wrap-anywhere">
            {move.event.title} ponavlja se {frequencyName(move.event)}. Novo vrijeme: {formatDay(move.date).toLowerCase()} u {move.time}.
          </p>
          {move.returning.length > 0 && (
            <p className="text-[15px] text-muted">
              Ako premjestiš cijeli niz na drugi dan, mogu se vratiti pojedinačno obrisani dani: {move.returning.map((d) => formatShort(d, today)).join(', ')}
            </p>
          )}
          <Button className="mt-2 min-h-[50px] px-3.5" onClick={() => { onClose(); move.one() }}>Samo {formatDay(move.start).toLowerCase()}</Button>
          <Button className="min-h-[50px] px-3.5" onClick={() => { onClose(); move.all() }}>Cijeli niz</Button>
          <Button variant="plain" className="min-h-[50px]" onClick={onClose}>Odustani</Button>
        </div>
      )}
    </Dialog>
  )
}
