/**
 * Luk prozora s nebom: 18:00 lijevo, 14:00 desno. Položaj je broj minuta od 18:00.
 * Crta se u mreži 300x160, sa središtem u (150, 150).
 */
export type Handle = 'bed' | 'wake'
/** Vremena u minutama od ponoći. */
export type SkyTimes = Record<Handle, number>

export const ARC = 1200
const START = 18 * 60
const DAY = 24 * 60
const STEP = 5
const CENTER = 150
const RADIUS = 116

const position = (minutes: number) => (minutes - START + DAY) % DAY

export const isOnArc = (minutes: number) => position(minutes) <= ARC

/** Vrijeme izvan luka drži ručku na rubu. */
export function handlePosition(handle: Handle, minutes: number): number {
  if (isOnArc(minutes)) return position(minutes)
  return handle === 'bed' ? 0 : ARC
}

export function arcPoint(pos: number): { x: number; y: number } {
  const angle = (Math.PI * pos) / ARC
  return { x: CENTER - RADIUS * Math.cos(angle), y: CENTER - RADIUS * Math.sin(angle) }
}

/** Položaj na luku iz točke u mreži 300x160; ispod vodoravnice nastavlja izvan raspona. */
export function pointPosition(x: number, y: number): number {
  let angle = Math.atan2(CENTER - y, CENTER - x)
  if (angle < 0 && x > CENTER) angle += 2 * Math.PI
  return (angle / Math.PI) * ARC
}

/** Pomiče ručku u koracima od 5 min, unutar luka i bez prelaska preko druge ručke. */
export function moveHandle(times: SkyTimes, handle: Handle, pos: number): SkyTimes {
  const other = handle === 'bed' ? 'wake' : 'bed'
  const otherPos = position(times[other])
  let min = 0
  let max = ARC
  if (isOnArc(times[other])) {
    const before = handlePosition(handle, times[handle]) < otherPos
    if (handle === 'bed' && before) max = Math.ceil(otherPos / STEP) * STEP - STEP
    if (handle === 'wake' && !before) min = Math.floor(otherPos / STEP) * STEP + STEP
  }
  const next = Math.min(ARC, Math.max(min, Math.min(max, Math.round(pos / STEP) * STEP)))
  return { ...times, [handle]: (next + START) % DAY }
}
