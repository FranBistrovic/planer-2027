import { useLayoutEffect } from 'react'
import { Link, Navigate, useLocation } from 'react-router'
import { Icon, type IconName } from './icons'
import { ScreenHeader } from './ScreenHeader'
import { usePhone } from './usePhone'
import { useSettingsNotice } from './useSettingsNotice'
import { useToday } from './useToday'

const MORE: [path: string, icon: IconName, label: string, text: string][] = [
  ['/knjiznica', 'library', 'Knjižnica', 'Čitam, polica i citati'],
  ['/kino', 'film', 'Kino', 'Pogledani filmovi i serije'],
  ['/zelje', 'star', 'Želje', 'Putovanja, stvari i dogovori'],
  ['/novac', 'wallet', 'Novac', 'Prihodi i troškovi'],
  ['/postavke', 'settings', 'Postavke', 'Ciljevi, izgled, lijekovi i kopija'],
]

const Dot = () => <span className="absolute top-0 -right-1 size-2 rounded-full bg-accent" />

/** Donja traka na iPhoneu; ostali ekrani su pod "Više". */
export function BottomBar() {
  const today = useToday()
  const { pathname } = useLocation()
  const notice = useSettingsNotice()
  const screen = pathname.split('/')[1]
  // Novi ekran počinje od vrha. Popisi koji pamte svoje mjesto vraćaju ga nakon ovoga.
  useLayoutEffect(() => { scrollTo(0, 0) }, [screen])
  const items: [to: string, icon: IconName, label: string, paths: string[]][] = [
    [`/dan/${today}`, 'home', 'Početna', ['/dan']],
    [`/mjesec/${today.slice(0, 7)}`, 'day', 'Kalendar', ['/mjesec', '/tjedan', '/godina']],
    ['/faks', 'cap', 'Faks', ['/faks']],
    [`/self-care/${today}`, 'leaf', 'Self care', ['/self-care', '/raspolozenje']],
    ['/vise', 'dots', 'Više', ['/vise', ...MORE.map(([path]) => path)]],
  ]
  return (
    <nav aria-label="Glavna navigacija" className="bottom-bar">
      {items.map(([to, icon, label, paths]) => {
        const active = paths.some((p) => pathname === p || pathname.startsWith(`${p}/`))
        return (
          <Link key={label} to={to} aria-current={active ? 'page' : undefined}>
            <span className="relative"><Icon name={icon} className={`size-6 ${active ? 'text-accent' : ''}`} />{label === 'Više' && notice && <Dot />}</span>
            <span>{label}</span>
            {label === 'Više' && notice && <span className="sr-only">, {notice.toLowerCase()}</span>}
          </Link>
        )
      })}
    </nav>
  )
}

export function MoreScreen() {
  const notice = useSettingsNotice()
  // Bočna traka već ima sve ekrane.
  if (!usePhone()) return <Navigate to="/dan" replace />
  return (
    <>
      <ScreenHeader title="Više" />
      <section aria-label="Ostali ekrani" className="glass px-2 py-1.5">
        {MORE.map(([path, icon, label, text]) => (
          <Link key={path} to={path} className="flex min-h-[68px] items-center gap-3.5 border-b border-hair px-2 last:border-b-0 active:bg-active">
            <span className="relative grid size-11 flex-none place-items-center rounded-button bg-active text-accent">
              <Icon name={icon} />{path === '/postavke' && notice && <Dot />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[17px] font-semibold">{label}</span>
              <span className="block text-[14px] text-muted">{(path === '/postavke' && notice) || text}</span>
            </span>
            <Icon name="right" className="size-[18px] text-accent" />
          </Link>
        ))}
      </section>
    </>
  )
}
