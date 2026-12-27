import type { ReactNode } from 'react'

/** Ikone sučelja i kategorija; crtaju se na mreži 24x24 bojom teksta. */
const ICONS = {
  day: <><rect x="4" y="5" width="16" height="15" rx="3" /><path d="M4 10h16M8 3v4M16 3v4" /><circle cx="12" cy="15" r="1.6" /></>,
  week: <><rect x="3" y="5" width="18" height="14" rx="3" /><path d="M9 5v14M15 5v14" /></>,
  month: <><rect x="4" y="4" width="16" height="16" rx="3" /><path d="M4 9.3h16M4 14.6h16M9.3 9.3V20M14.6 9.3V20" /></>,
  year: <><rect x="4" y="4" width="6.5" height="6.5" rx="1.5" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" /></>,
  library: <path d="M5 4h4v16H5zM9 7h4v13H9zM14 7.6l3.8-1 3.3 12.4-3.8 1z" />,
  settings: <><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></>,
  left: <path d="M14.5 5.5L8 12l6.5 6.5" />,
  right: <path d="M9.5 5.5L16 12l-6.5 6.5" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  cap: <path d="M2.5 9.5L12 5l9.5 4.5L12 14zM6.5 11.5V16c3 2.3 8 2.3 11 0v-4.5M21.5 9.5V15" />,
  case: <><rect x="3.5" y="8" width="17" height="11.5" rx="3" /><path d="M9 8V5.5h6V8M3.5 13h17" /></>,
  book: <path d="M12 6.5C9.5 4.5 6 4.5 3.5 5.5v13c2.5-1 6-1 8.5 1 2.5-2 6-2 8.5-1v-13c-2.5-1-6-1-8.5 1zM12 6.5v13" />,
  ticket: <path d="M3.5 7h17v3.5a1.5 1.5 0 000 3V17h-17v-3.5a1.5 1.5 0 000-3zM14.5 7v10" />,
  dumbbell: <path d="M7 7v10M17 7v10M4 9.5v5M20 9.5v5M7 12h10" />,
  cake: <path d="M4.5 20v-7a2 2 0 012-2h11a2 2 0 012 2v7zM4.5 15.5c2.5 2 5 0 7.5 0s5 2 7.5 0M12 11V7.5M12 4.5v.2" />,
  cross: <path d="M9.5 4h5v5.5H20v5h-5.5V20h-5v-5.5H4v-5h5.5z" />,
  star: <path d="M12 4l2.5 5.2 5.7.8-4.1 4 1 5.7L12 17l-5.1 2.7 1-5.7-4.1-4 5.7-.8z" />,
} satisfies Record<string, ReactNode>

export type IconName = keyof typeof ICONS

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
