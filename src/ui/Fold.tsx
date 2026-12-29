import { useState, type ReactNode } from 'react'
import { Icon } from './icons'

/** Sklopljeni dio kartice s brojem stavki, npr. "Ispunjeno". */
export function Fold({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <section aria-label={title}>
      <h3 className="text-[17px]">
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-[46px] w-full items-center gap-2 rounded-button px-1.5 text-left active:bg-active">
          {title}
          <span className="ml-auto text-[15px] font-[450] text-muted tabular-nums">{count}</span>
          <Icon name="right" className={`size-5 text-accent ${open ? '-rotate-90' : 'rotate-90'}`} />
        </button>
      </h3>
      {open && children}
    </section>
  )
}
