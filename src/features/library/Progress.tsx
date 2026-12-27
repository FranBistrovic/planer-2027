import type { Book } from '../../data/types'
import { pagesCount, percentRead } from '../../domain/books'
import { formatNumber } from '../../domain/numbers'

/** Linija napretka; bez ukupnog broja stranica samo koliko ih je pročitano. */
export function Progress({ book: { totalPages }, read, className = '' }: { book: Book; read: number; className?: string }) {
  if (!totalPages) return <span className={`block text-[15px] font-semibold ${className}`}>{read ? pagesCount(read) : 'Još bez stranica'}</span>
  const percent = percentRead(totalPages, read)
  return (
    <span className={`block w-full text-[15px] ${className}`}>
      <span className="mb-[7px] flex justify-between gap-2 whitespace-nowrap">
        <span className="font-semibold">{formatNumber(read)} od {formatNumber(totalPages)} str.</span>
        <span className="text-muted">{percent} %</span>
      </span>
      <span className="block h-1.5 overflow-hidden rounded-full bg-active">
        <span className="block h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${percent}%` }} />
      </span>
    </span>
  )
}
