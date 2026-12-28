import type { ReactNode } from 'react'

/** Ikone sučelja i kategorija; crtaju se na mreži 24x24 bojom teksta. */
const ICONS = {
  day: <><rect x="4" y="5" width="16" height="15" rx="3" /><path d="M4 10h16M8 3v4M16 3v4" /><circle cx="12" cy="15" r="1.6" /></>,
  week: <><rect x="3" y="5" width="18" height="14" rx="3" /><path d="M9 5v14M15 5v14" /></>,
  month: <><rect x="4" y="4" width="16" height="16" rx="3" /><path d="M4 9.3h16M4 14.6h16M9.3 9.3V20M14.6 9.3V20" /></>,
  year: <><rect x="4" y="4" width="6.5" height="6.5" rx="1.5" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" /></>,
  library: <path d="M5 4h4v16H5zM9 7h4v13H9zM14 7.6l3.8-1 3.3 12.4-3.8 1z" />,
  film: <><rect x="3.5" y="9" width="17" height="11" rx="2.5" /><path d="M3.800 9L3.200 6.200 19 3l.6 2.900zM8.300 5.200l2.200 2.400M13.300 4.200l2.200 2.400" /></>,
  settings: <><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></>,
  leaf: <path d="M12 20.5v-8M12 15c-4.5 0-7.5-2.6-8-7.5 4.8 0 8 2.7 8 7.5zM12 12.5c0-4.6 2.8-7.7 8-8 0 5-3 8-8 8z" />,
  wallet: <><rect x="3.5" y="6.5" width="17" height="12.5" rx="3" /><path d="M20.5 11H16a2 2 0 000 4h4.5M6.5 6.5L15 3.8v2.7" /></>,
  pen: <path d="M5 19l1-4L16.5 4.5l3 3L9 18zM14 7l3 3" />,
  paste: <><rect x="5" y="5.5" width="14" height="15" rx="3" /><path d="M9 5.5V4h6v1.5M9 11.5h6M9 15.5h4" /></>,
  left: <path d="M14.5 5.5L8 12l6.5 6.5" />,
  right: <path d="M9.5 5.5L16 12l-6.5 6.5" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  plus: <path d="M12 5v14M5 12h14" />,
  undo: <path d="M8 5L4 9l4 4M4 9h10a5 5 0 010 10h-3" />,
  trash: <path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l.8 12.5h9.4L17.5 7M10.3 10.5v5.5M13.7 10.5v5.5" />,
  search: <><circle cx="10.8" cy="10.8" r="6.3" /><path d="M15.5 15.5L20 20" /></>,
  photo: <><rect x="3.5" y="5" width="17" height="14" rx="3" /><circle cx="8.7" cy="10" r="1.6" /><path d="M4 17l5-4 3.5 2.6L16 12l4.4 4" /></>,
  gift: <><rect x="4" y="9" width="16" height="4" rx="1.2" /><path d="M5.500 13v7h13v-7M12 9v11M12 9C8 9 6.500 7.500 7 6c.7-2 4.200-1.500 5 3 .8-4.500 4.300-5 5-3 .5 1.500-1 3-5 3" /></>,
  fork: <path d="M7 4v5a2.500 2.500 0 005 0V4M9.500 4v16M17 20v-6.500h-2.500V8c0-2.500 1-4 2.500-4z" />,
  bus: <><rect x="4.500" y="4" width="15" height="13.500" rx="3" /><path d="M4.500 11.500h15M8 17.500V20M16 17.500V20M8 14.500h.2M15.800 14.500h.2" /></>,
  bag: <path d="M5.500 8.500h13l1 11.500h-15zM9 11V7.500a3 3 0 016 0V11" />,
  dots: <><circle cx="12" cy="12" r="8.500" /><path d="M8 12h.1M12 12h.1M16 12h.1" /></>,
  external: <path d="M10 5.500H6.500a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2V14M13.500 4.500h6v6M19.500 4.500L11 13" />,
  close: <path d="M7 7l10 10M17 7L7 17" />,
  clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
  cap: <path d="M2.5 9.5L12 5l9.5 4.5L12 14zM6.5 11.5V16c3 2.3 8 2.3 11 0v-4.5M21.5 9.5V15" />,
  case: <><rect x="3.5" y="8" width="17" height="11.5" rx="3" /><path d="M9 8V5.5h6V8M3.5 13h17" /></>,
  book: <path d="M12 6.5C9.5 4.5 6 4.5 3.5 5.5v13c2.5-1 6-1 8.5 1 2.5-2 6-2 8.5-1v-13c-2.5-1-6-1-8.5 1zM12 6.5v13" />,
  ticket: <path d="M3.5 7h17v3.5a1.5 1.5 0 000 3V17h-17v-3.5a1.5 1.5 0 000-3zM14.5 7v10" />,
  dumbbell: <path d="M7 7v10M17 7v10M4 9.5v5M20 9.5v5M7 12h10" />,
  cake: <path d="M4.5 20v-7a2 2 0 012-2h11a2 2 0 012 2v7zM4.5 15.5c2.5 2 5 0 7.5 0s5 2 7.5 0M12 11V7.5M12 4.5v.2" />,
  cross: <path d="M9.5 4h5v5.5H20v5h-5.5V20h-5v-5.5H4v-5h5.5z" />,
  star: <path d="M12 4l2.5 5.2 5.7.8-4.1 4 1 5.7L12 17l-5.1 2.7 1-5.7-4.1-4 5.7-.8z" />,
  heart: <path d="M12 19.5C5 15 3.5 11.5 4 8.8c.8-4 6-4.5 8-.8 2-3.7 7.2-3.2 8 .8.5 2.7-1 6.2-8 10.7z" />,
  home: <path d="M4 11.5L12 5l8 6.5V20h-5.5v-5h-5v5H4z" />,
  plane: <path d="M20.5 4L3.5 11l6 2.5L12 20zM9.5 13.5L20.5 4" />,
  cart: <><path d="M3 5h2.5l2 10h10l2-7H6.3" /><circle cx="9" cy="19" r="1.3" /><circle cx="16.5" cy="19" r="1.3" /></>,
  moon: <path d="M19.5 14.5A8 8 0 119.5 4.5a6.5 6.5 0 0010 10z" />,
  cup: <path d="M5.5 4h13l-1.6 15a1.8 1.8 0 01-1.8 1.6H8.9A1.8 1.8 0 017.1 19zM6.3 11h11.4" />,
  pill: <><rect x="2.8" y="8" width="18.4" height="8" rx="4" transform="rotate(-45 12 12)" /><path d="M9.2 9.2l5.6 5.6" /></>,
  note: <><path d="M9 17.5V6l10-2v11.5" /><circle cx="6.5" cy="17.5" r="2.5" /><circle cx="16.5" cy="15.5" r="2.5" /></>,
  lecture: <><rect x="3.5" y="4.500" width="17" height="11" rx="2" /><path d="M7.500 8.500h7M7.500 11.500h4M12 15.500V20M8.500 20h7" /></>,
  exercise: <path d="M9 4h6M10.300 4v5.500L5.300 17.800A1.600 1.600 0 006.700 20.200h10.600a1.600 1.600 0 001.400-2.400L13.700 9.500V4M8 14.500h8" />,
  exam: <><path d="M14 3.500H7.500a2 2 0 00-2 2v13a2 2 0 002 2h9a2 2 0 002-2V8zM14 3.500V8h4.500" /><path d="M9 14l2.200 2.200L15 12" /></>,
  task: <><circle cx="12" cy="12" r="8.500" /><path d="M8.300 12.300l2.600 2.600 4.800-5.300" /></>,
} satisfies Record<string, ReactNode>

export type IconName = keyof typeof ICONS

/** Ikone koje se mogu odabrati za kategoriju; ključ se sprema u bazu. */
export const CATEGORY_ICONS: [key: IconName, label: string][] = [
  ['star', 'Zvijezda'], ['heart', 'Srce'], ['home', 'Kuća'], ['plane', 'Avion'], ['cart', 'Kolica'],
  ['note', 'Nota'], ['cap', 'Studentska kapa'], ['case', 'Aktovka'], ['book', 'Knjiga'],
  ['ticket', 'Ulaznica'], ['dumbbell', 'Uteg'], ['cake', 'Torta'], ['cross', 'Križ'],
]

/** Ikone za kategorije novca. */
export const MONEY_ICONS: [key: IconName, label: string][] = [
  ['cart', 'Kolica'], ['fork', 'Pribor'], ['home', 'Kuća'], ['bus', 'Autobus'], ['cap', 'Studentska kapa'], ['bag', 'Torba'],
  ['cross', 'Križ'], ['case', 'Aktovka'], ['gift', 'Dar'], ['ticket', 'Ulaznica'], ['book', 'Knjiga'], ['plane', 'Avion'],
  ['dumbbell', 'Uteg'], ['heart', 'Srce'], ['note', 'Nota'], ['dots', 'Tri točke'],
]

const isIconName = (name: string): name is IconName => Object.hasOwn(ICONS, name)

export function Icon({ name, className = 'size-[22px]' }: { name: IconName; className?: string }) {
  return (
    <svg
      className={`flex-none ${className}`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ICONS[name]}
    </svg>
  )
}

/** Ključ ikone dolazi iz baze, pa nepoznat ključ dobiva zvjezdicu. */
export const categoryIconName = (key: string): IconName => (isIconName(key) ? key : 'star')
