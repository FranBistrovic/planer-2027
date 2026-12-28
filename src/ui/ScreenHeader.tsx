import { Link, useNavigate } from 'react-router'
import { Button } from './Button'
import { Icon } from './icons'

export interface PeriodNav {
  previous: { to: string; label: string }
  next: { to: string; label: string }
  /** Vodi na razdoblje u kojem je današnji dan. */
  current: string
}

const arrow = 'grid size-11 place-items-center rounded-button bg-fill shadow-hairline active:bg-active'

export function PeriodControls({ nav }: { nav: PeriodNav }) {
  const navigate = useNavigate()
  return (
    <div className="flex flex-none gap-1.5">
      <Link to={nav.previous.to} aria-label={nav.previous.label} className={arrow}><Icon name="left" /></Link>
      <Button className="px-4" onClick={() => navigate(nav.current)}>Danas</Button>
      <Link to={nav.next.to} aria-label={nav.next.label} className={arrow}><Icon name="right" /></Link>
    </div>
  )
}

export function ScreenHeader({ title, subtitle, nav }: { title: string; subtitle?: string; nav?: PeriodNav }) {
  return (
    <header className={`${nav ? 'nav-header ' : ''}flex min-h-[52px] items-center justify-between gap-3 px-1.5 py-1`}>
      <div>
        <h1 className="text-[31px] tracking-[-.022em]">{title}</h1>
        {subtitle && <p className="mt-0.5 text-muted">{subtitle}</p>}
      </div>
      {nav && <PeriodControls nav={nav} />}
    </header>
  )
}
