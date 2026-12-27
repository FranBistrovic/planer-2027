/**
 * Izlazak i zalazak sunca u Hrvatskoj (Zagreb) i izgled neba u nekom trenutku.
 * Sve su vrijednosti UTC trenuci, pa promjena računanja vremena na njih ne utječe.
 */
const MINUTE = 60_000
const DAY = 86_400_000
const RAD = Math.PI / 180
const LATITUDE = 45.8
const LONGITUDE = 16
/** Sunce je ispod obzora kad mu nestane gornji rub, uz lom svjetlosti. */
const HORIZON = 90.833

export interface SunTimes {
  rise: number
  set: number
}

/** Izračun NOAA, točan na oko minutu. `day` je ponoć UTC traženog datuma. */
function timesOf(day: number): SunTimes {
  const century = ((day + 11 * 60 * MINUTE) / DAY + 2440587.5 - 2451545) / 36525
  const mean = (280.46646 + century * (36000.76983 + century * .0003032)) * RAD
  const anomaly = (357.52911 + century * (35999.05029 - .0001537 * century)) * RAD
  const eccentricity = .016708634 - century * .000042037
  const center = Math.sin(anomaly) * (1.914602 - century * .004817) + Math.sin(2 * anomaly) * .019993 + Math.sin(3 * anomaly) * .000289
  const node = (125.04 - 1934.136 * century) * RAD
  const longitude = mean + (center - .00569 - .00478 * Math.sin(node)) * RAD
  const tilt = (23.439291 - .0130042 * century + .00256 * Math.cos(node)) * RAD
  const declination = Math.asin(Math.sin(tilt) * Math.sin(longitude))
  const y = Math.tan(tilt / 2) ** 2
  // Razlika sunčanog i satnog podneva, u minutama.
  const equation = 4 / RAD * (y * Math.sin(2 * mean) - 2 * eccentricity * Math.sin(anomaly)
    + 4 * eccentricity * y * Math.sin(anomaly) * Math.cos(2 * mean)
    - .5 * y * y * Math.sin(4 * mean) - 1.25 * eccentricity ** 2 * Math.sin(2 * anomaly))
  const latitude = LATITUDE * RAD
  const half = Math.acos(Math.cos(HORIZON * RAD) / (Math.cos(latitude) * Math.cos(declination)) - Math.tan(latitude) * Math.tan(declination)) / RAD * 4
  const noon = 720 - 4 * LONGITUDE - equation
  return { rise: Math.round(day + (noon - half) * MINUTE), set: Math.round(day + (noon + half) * MINUTE) }
}

const utcDay = (now: Date) => Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())

/** Izlazak i zalazak na lokalni datum trenutka `now`. */
export const sunTimes = (now: Date): SunTimes => timesOf(utcDay(now))

export interface Sky {
  body: 'sun' | 'moon'
  /** Dio puta od izlaska (0) do zalaska (1); mjesec ide od zalaska do izlaska. */
  progress: number
  /** Vidljivost slojeva, 0-1. Dan prekriva svitanje i sumrak, a oni noć. */
  dawn: number
  dusk: number
  day: number
  /** Osvijetljenost brežuljaka. */
  light: number
  stars: number
}

const clamp = (x: number) => Math.max(0, Math.min(1, x))
/** Blagi prijelaz od 0 do 1. */
const smooth = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x))
const nearest = (values: number[]) => values.reduce((a, b) => (Math.abs(b) < Math.abs(a) ? b : a))

export function skyAt(now: Date): Sky {
  const time = now.getTime()
  const days = [-1, 0, 1].map((n) => timesOf(utcDay(now) + n * DAY))
  const sun = days.find((d) => time >= d.rise && time < d.set)
  const next = days.findIndex((d) => time < d.rise)
  const [from, to] = sun ? [sun.rise, sun.set] : [days[next - 1].set, days[next].rise]
  // Minute od najbližeg izlaska i zalaska; prije njih su negativne.
  const rise = nearest(days.map((d) => (time - d.rise) / MINUTE))
  const set = nearest(days.map((d) => (time - d.set) / MINUTE))
  return {
    body: sun ? 'sun' : 'moon',
    progress: (time - from) / (to - from),
    dawn: Math.abs(rise) < 120 ? smooth((rise + 60) / 60) : 0,
    dusk: Math.abs(set) >= 120 ? 0 : set > 0 ? smooth((60 - set) / 60) : smooth((set + 90) / 70),
    day: sun ? smooth((time - from) / MINUTE / 85) * smooth((to - time) / MINUTE / 85) : 0,
    light: sun ? 1 : Math.max(rise < 0 ? smooth((rise + 55) / 55) : 0, set >= 0 ? smooth((55 - set) / 55) : 0),
    stars: sun ? 0 : 1 - smooth(Math.max(rise < 0 ? (rise + 70) / 60 : 0, set >= 0 ? (60 - set) / 50 : 0)),
  }
}

/**
 * Mjesto na luku u postocima širine i visine. Uz rub se diže strmo, a iznad
 * pozdrava je gotovo ravan, pa ne prelazi preko teksta.
 */
export function skyPoint(progress: number): { x: number; y: number } {
  const angle = Math.PI * clamp(progress)
  const cos = Math.cos(angle)
  return { x: 50 - 50 * Math.sign(cos) * Math.sqrt(Math.abs(cos)), y: 100 - 100 * Math.sqrt(Math.max(0, Math.sin(angle))) }
}
