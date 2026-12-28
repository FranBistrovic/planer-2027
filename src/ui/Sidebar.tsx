import { Link, useLocation } from 'react-router'
import { useSettings } from '../data/settings'
import { isBackupDue } from '../domain/reminder'
import { Icon, type IconName } from './icons'
import { useToday } from './useToday'

export function Sidebar() {
  const today = useToday()
  const { pathname } = useLocation()
  const settings = useSettings()
  const backupDue = !!settings && isBackupDue(today, settings)
  // `also` su adrese koje pripadaju istoj stavci.
  const items: [path: string, param: string, icon: IconName, label: string, also?: string[]][] = [
    ['/dan', `/${today}`, 'home', 'Početna'],
    ['/mjesec', `/${today.slice(0, 7)}`, 'day', 'Kalendar', ['/tjedan', '/godina']],
    ['/faks', '', 'cap', 'Faks'],
    ['/self-care', `/${today}`, 'leaf', 'Self care', ['/raspolozenje']],
    ['/knjiznica', '', 'library', 'Knjižnica'],
    ['/kino', '', 'film', 'Kino'],
    ['/zelje', '', 'star', 'Želje'],
    ['/novac', '', 'wallet', 'Novac'],
    ['/postavke', '', 'settings', 'Postavke'],
  ]

  return (
    <nav
      aria-label="Glavna navigacija"
      className="glass sticky top-[var(--inset-top)] flex h-[calc(100dvh-var(--inset-top)-var(--inset-bottom))] min-h-[440px] flex-col gap-1 p-2 landscape:p-2.5"
    >
      {items.map(([path, param, icon, label, also = []]) => {
        const active = [path, ...also].some((p) => pathname === p || pathname.startsWith(`${p}/`))
        return (
          <Link
            key={path}
            to={path + param}
            aria-current={active ? 'page' : undefined}
            className={`flex min-h-[62px] flex-col items-center justify-center gap-1 rounded-nav text-[13px] last:mt-auto landscape:min-h-12 landscape:flex-row landscape:justify-start landscape:gap-[11px] landscape:px-3 landscape:text-[15.5px] ${
              active ? 'bg-active font-semibold' : 'font-medium'
            }`}
          >
            <span className="relative">
              <Icon name={icon} className={`size-[22px] ${active ? 'text-accent' : ''}`} />
              {path === '/postavke' && backupDue && <span className="absolute -top-1 -right-1.5 size-2 rounded-full bg-accent" />}
            </span>
            <span>{label}</span>
            {path === '/postavke' && backupDue && <span className="sr-only">, vrijeme je za sigurnosnu kopiju</span>}
          </Link>
        )
      })}
    </nav>
  )
}
