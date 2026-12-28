import { CRESCENT } from '../day/skyArt'

/**
 * Vlastiti crtež livade i biljaka. Oblici nastaju iz stalnih sjemena, pa su uvijek
 * isti; biljke se zatim samo ponavljaju kroz <use>. Boje su u tokens.css (--o-*).
 */
type Point = readonly [x: number, y: number]
type Oval = readonly [x: number, y: number, rx: number, ry: number]
type Branch = readonly [x: number, y: number, from: number, width: number]
type Random = () => number

function randomFrom(seed: number): Random {
  let state = seed
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 4294967296
  }
}

const TURN = 2 * Math.PI
export const round = (n: number) => Math.round(n * 10) / 10
const times = <T>(count: number, make: (i: number) => T) => Array.from({ length: count }, (_, i) => make(i))

/** Glatka krivulja kroz točke. */
function curve(points: Point[], closed = true): string {
  const n = points.length
  const at = (i: number) => (closed ? points[(i + n) % n] : points[Math.max(0, Math.min(n - 1, i))])
  let path = `M${round(points[0][0])} ${round(points[0][1])}`
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    const controls = [b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6, c[0], c[1]]
    path += `C${controls.map(round).join(' ')}`
  }
  return closed ? `${path}Z` : path
}

/** Nepravilan oval; `wobble` je najveće odstupanje od pravilnog. */
const blob = ([cx, cy, rx, ry]: Oval, corners: number, wobble: number, random: Random) =>
  curve(times(corners, (i) => {
    const angle = (i / corners) * TURN
    const scale = 1 + (random() - .5) * 2 * wobble
    return [cx + Math.cos(angle) * rx * scale, cy + Math.sin(angle) * ry * scale] as const
  }))

/* ---- biljke; korijen je u (0, 0) ---- */

/** Krošnja: tijelo, sjena, svjetlija skupina lišća i sitni listovi. */
function crown(species: number, parts: readonly Oval[], random: Random, density: number): string {
  let art = parts.map((part) => `<path d="${blob(part, 11, .075, random)}" fill="url(#o-c${species})"/>`).join('')
  for (const [x, y, rx, ry] of parts) {
    art += `<path d="${blob([x + rx * .2, y + ry * .42, rx * .7, ry * .45], 8, .12, random)}" fill="var(--o-d${species})" opacity=".3"/>`
    art += `<path d="${blob([x - rx * .26, y - ry * .36, rx * .52, ry * .42], 8, .14, random)}" fill="var(--o-l${species})" opacity=".5"/>`
    for (let i = Math.round((density * rx * ry) / 700); i > 0; i--) {
      const angle = random() * TURN
      const distance = Math.sqrt(random()) * .9
      const lx = round(x + Math.cos(angle) * rx * distance)
      const ly = round(y + Math.sin(angle) * ry * distance)
      const lit = (lx - x) / rx + (ly - y) / ry < .1
      art += `<ellipse cx="${lx}" cy="${ly}" rx="2.6" ry="1.3" transform="rotate(${Math.round(random() * 180)} ${lx} ${ly})" fill="var(--o-${lit ? 'l' : 'd'}${species})" opacity="${lit ? .75 : .45}"/>`
    }
  }
  return art
}

const trunk = (h: number, w: number, branches: readonly Branch[]) =>
  `<path d="M${-w} 0C${-w * .55} ${-h * .25} ${-w * .6} ${-h * .6} ${-w * .5} ${-h}H${w * .5}C${w * .55} ${-h * .6} ${w * .6} ${-h * .25} ${w * 1.15} 0C${w * .4} 1.6 ${-w * .4} 1.6 ${-w} 0Z" fill="url(#o-trunk)"/>`
  + branches.map(([x, y, from, width]) =>
    `<path d="M0 ${-h * from}Q${x * .25} ${y * .8} ${x} ${y}" stroke="var(--o-trunk1)" stroke-width="${width}" fill="none" stroke-linecap="round"/>`).join('')

const berries = (points: readonly Point[], species: number, rx: number, ry = rx) =>
  points.map(([x, y]) =>
    `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="var(--o-f${species})"/><circle cx="${x - rx * .3}" cy="${y - ry * .35}" r="${rx * .3}" fill="var(--o-shine)" opacity=".7"/>`).join('')

const pears = (points: readonly Point[]) =>
  points.map(([x, y]) =>
    `<path d="M${x} ${y - 4.2}C${x + 1.5} ${y - 1.5} ${x + 3.2} ${y} ${x + 2.6} ${y + 2}A2.9 2.9 0 0 1 ${x - 2.6} ${y + 2}C${x - 3.2} ${y} ${x - 1.5} ${y - 1.5} ${x} ${y - 4.2}Z" fill="var(--o-f2)"/>`).join('')

const cherries = (points: readonly Point[]) =>
  points.map(([x, y]) =>
    `<path d="M${x - 2.5} ${y + 4}Q${x - 1} ${y - 1} ${x + 1} ${y - 3}Q${x + 2.5} ${y} ${x + 3} ${y + 4}" fill="none" stroke="var(--o-d3)" stroke-width=".8"/>`
    + berries([[x - 2.5, y + 5], [x + 3, y + 5.5]], 3, 2.2)).join('')

interface Plant {
  trunk: [height: number, width: number, branches: Branch[]]
  crown: Oval[]
  density: number
  fruit: string
  /** Krošnja mladice. */
  young: Oval[]
  /** Pojednostavljena krošnja za male livade u prikazu godine. */
  simple: Oval[]
}

/** Jabuka, kruška, trešnja, šljiva i breskva, istim redom kao `Species`. */
const PLANTS: Plant[] = [
  {
    trunk: [40, 5, [[-17, -50, .6, 3], [16, -52, .65, 2.8]]],
    crown: [[-17, -56, 20, 17], [18, -57, 20, 17], [0, -72, 25, 21]],
    density: 34,
    fruit: berries([[-24, -54], [-9, -62], [10, -52], [25, -60], [4, -79], [-10, -80], [17, -72]], 1, 2.9),
    young: [[-7, -34, 9, 8], [8, -35, 9, 8], [0, -43, 11, 10]],
    simple: [[-17, -56, 20, 17], [18, -57, 20, 17], [0, -72, 25, 21]],
  },
  {
    trunk: [38, 4.4, [[-10, -50, .7, 2.4], [10, -54, .7, 2.4]]],
    crown: [[0, -52, 23, 19], [0, -70, 19, 20], [1, -89, 12.5, 15]],
    density: 36,
    fruit: pears([[-13, -50], [8, -46], [-4, -64], [13, -62], [-8, -78], [5, -84]]),
    young: [[0, -34, 11, 10], [0, -44, 9, 10], [1, -54, 5.5, 7]],
    simple: [[0, -54, 23, 20], [0, -78, 16, 24]],
  },
  {
    trunk: [42, 4.6, [[-26, -56, .55, 3], [27, -57, .6, 2.9], [-9, -62, .8, 2.3]]],
    crown: [[-26, -60, 19, 13], [27, -61, 19, 13], [1, -69, 27, 17], [-10, -77, 16, 10]],
    density: 40,
    fruit: cherries([[-30, -56], [-14, -60], [7, -55], [24, -55], [34, -62], [-3, -72]]),
    young: [[-11, -36, 10, 6.5], [11, -38, 10, 6.5], [0, -42, 12, 8]],
    simple: [[-26, -60, 19, 13], [27, -61, 19, 13], [1, -70, 27, 18]],
  },
  {
    trunk: [34, 5.2, [[-13, -46, .6, 3], [14, -46, .6, 3]]],
    crown: [[-13, -50, 19, 18], [14, -51, 19, 18], [1, -66, 21, 19]],
    density: 38,
    fruit: berries([[-19, -48], [-4, -54], [12, -46], [22, -55], [-6, -71], [9, -68]], 4, 2.5, 3.4),
    young: [[-6, -32, 10, 9], [7, -34, 10, 9], [1, -42, 10, 9]],
    simple: [[-13, -50, 19, 18], [14, -51, 19, 18], [1, -66, 21, 19]],
  },
  {
    trunk: [44, 4.6, [[-23, -52, .55, 3.2], [23, -60, .6, 3], [2, -74, .9, 2.6]]],
    crown: [[-23, -57, 16.5, 13.5], [24, -65, 16.5, 13.5], [-1, -81, 20, 15.5]],
    density: 40,
    fruit: berries([[-29, -55], [-17, -60], [18, -62], [31, -66], [-8, -80], [8, -84], [1, -74]], 5, 3),
    young: [[-11, -35, 9, 7], [11, -39, 9, 7], [0, -48, 10, 8]],
    simple: [[-23, -57, 17, 14], [24, -65, 17, 14], [-1, -81, 20, 16]],
  },
]

const shadow = (x: number, rx: number, ry: number) => `<ellipse cx="${x}" cy="1" rx="${rx}" ry="${ry}" fill="url(#o-shadow)"/>`

const plants = PLANTS.map((plant, i) => {
  const species = i + 1
  const tree = trunk(...plant.trunk) + crown(species, plant.crown, randomFrom(40 + i), plant.density) + plant.fruit
  const sapling = trunk(28, 2.6, [[-6, -34, .6, 1.5], [6, -35, .7, 1.5]]) + crown(species, plant.young, randomFrom(60 + i), 46)
  const simple = '<path d="M-4 0L-3 -42H3L5 0Z" fill="var(--o-trunk2)"/>'
    + plant.simple.map(([x, y, rx, ry]) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="url(#o-c${species})"/>`).join('')
  return `<g id="o-tree${species}">${shadow(6, 34, 8)}${tree}</g>`
    + `<g id="o-sapling${species}"><g transform="scale(1.18)">${shadow(3, 17, 5)}${sapling}</g></g>`
    + `<g id="o-simple${species}">${shadow(4, 28, 7)}${simple}</g>`
}).join('')

const sprout = `<g id="o-sprout"><g transform="scale(1.35)">${shadow(2, 12, 3.5)}
<path d="M0 0C.8 -6 -.6 -11 0 -17" stroke="var(--o-stem)" stroke-width="2" fill="none" stroke-linecap="round"/>
<path d="M0 -10C-7 -9 -12 -13 -13.5 -19 -7 -20 -1.5 -17 0 -10Z" fill="var(--o-leaf2)"/>
<path d="M0 -15C1 -22 6 -26 13 -26.5 13 -20 8 -15 0 -15Z" fill="var(--o-leaf1)"/>
<path d="M0 -10Q-6 -14 -11 -17.5M0 -15Q5 -20 10.5 -24" stroke="var(--o-vein)" stroke-width=".7" fill="none"/></g></g>`

/* ---- livada ---- */

/** Isti obrisi brežuljaka kao uz pozdrav. */
const FAR_HILLS = 'M0 6Q60 2 130 17T330 25T520 9T700 15V400H0Z'
const NEAR_HILLS = 'M0 17Q90 12 190 27T400 32T590 21T700 27V400H0Z'

/** Mekani pojasevi trave: središte i polumjeri; `x` i `rx` su dijelovi širine. */
const BANDS = [
  [.2, 150, .2, 9, 1, .5], [.7, 142, .24, 7, 1, .45], [.45, 192, .26, 9, 3, .3], [.88, 205, .18, 12, 1, .35],
  [.1, 226, .18, 13, 3, .32], [.72, 246, .16, 8, 1, .3], [.2, 288, .24, 12, 3, .4], [.84, 290, .22, 12, 3, .4],
]
const POND = 'M-100 4C-98 -46 -52 -88 4 -94C62 -100 102 -52 100 2C98 58 46 96 -6 98C-60 100 -102 52 -100 4Z'

const stars = (width: number, count: number, size: number) => {
  const random = randomFrom(17)
  return `<g fill="var(--o-star)">${times(count, () =>
    `<circle cx="${round(random() * width)}" cy="${round(random() * 88)}" r="${round(size + random() * .7)}" opacity="${round(.35 + random() * .6)}"/>`).join('')}</g>`
}

/** Sunce danju, a mjesec u tamnoj temi; onaj drugi je proziran. */
const orb = (x: number) => `<circle cx="${x}" cy="40" r="50" fill="url(#o-halo)" style="opacity:var(--o-halo)"/>
<circle cx="${x}" cy="40" r="14" fill="var(--o-sun)"/><path transform="translate(${round(x - 20)} 19) scale(1.12)" d="${CRESCENT}" fill="var(--o-moon)"/>`

function lake(x: number, y: number, scale: number): string {
  const oval = (rx: number, ry: number, fill: string, drop = 0) =>
    `<path transform="translate(${x} ${round(y + drop)}) scale(${round(rx * scale) / 100} ${round(ry * scale) / 100})" d="${POND}" fill="${fill}"/>`
  return `${oval(100, 25, 'var(--o-shore)', 1)}${oval(93, 21, 'url(#o-water)')}<g transform="translate(${x} ${round(y)}) scale(${round(scale * 10) / 10})">
<path d="M-62 -5q20 -4 40 0M-30 7q26 -5 54 0M26 -7q18 -4 36 0M2 -1q14 -3 28 0" stroke="var(--o-shine)" stroke-width="1.6" stroke-linecap="round" fill="none" opacity=".55"/>
<g fill="var(--o-stone)"><ellipse cx="-84" cy="15" rx="8" ry="4.5"/><ellipse cx="-73" cy="19" rx="5" ry="3"/><ellipse cx="83" cy="14" rx="7" ry="4"/></g>
<path d="M80 -8q-2 -13 -6 -19M84 -7q0 -14 1 -24M88 -6q3 -11 7 -16M-90 2q-3 -10 -7 -14M-86 1q0 -12 1 -19" stroke="var(--o-reed)" stroke-width="1.6" stroke-linecap="round" fill="none"/></g>`
}

/** Sitna trava i cvjetići, svugdje osim u jezercu. */
function tufts(width: number, height: number, lakeX: number, lakeY: number): string {
  const random = randomFrom(5)
  let grass = ''
  for (let i = 0; i < width / 5.5; i++) {
    const near = random()
    const x = round(random() * width)
    const y = round(122 + near * (height - 126))
    if (((x - lakeX) / 114) ** 2 + ((y - lakeY) / 36) ** 2 < 1) continue
    const h = 3 + near * 4 + random() * 2
    const [low, high] = [round(-h * .6), round(-h * .8)]
    grass += `<path d="M${round(x - 3)} ${y}q-1 ${low} -3 ${high}M${x} ${y}v${round(-h)}M${round(x + 3)} ${y}q1 ${low} 3 ${high}" opacity="${round(.35 + random() * .35)}"/>`
    if (i % 4 === 0) grass += `<circle cx="${round(x + 7)}" cy="${round(y - 3)}" r="${round(1.1 + near * .8)}" fill="var(--o-flower)" stroke="none"/>`
  }
  return `<g stroke="var(--o-tuft)" stroke-width="1.1" stroke-linecap="round" fill="none">${grass}</g>`
}

/** Nebo, brežuljci, trava i jezerce, bez biljaka. Mala livada nema oblaka ni sitne trave. */
export function landscape(width: number, height: number, small = false): string {
  const stretch = width / 700
  const at = (part: number) => round(width * part)
  const [lakeX, lakeY] = [at(.5), height - 38]
  const clouds = [[.05, 18, .62, .75], [.36, 4, .5, .55], [.57, 30, .42, .4]].map(([x, y, scale, opacity]) =>
    `<use href="#o-cloud" transform="translate(${at(x)} ${y}) scale(${scale})" opacity="${opacity}"/>`).join('')
  const bands = BANDS.map(([x, y, rx, ry, grass, opacity]) =>
    `<ellipse cx="${at(x)}" cy="${round((y * height) / 300)}" rx="${at(rx)}" ry="${ry}" fill="var(--o-grass${grass})" opacity="${opacity}"/>`).join('')
  return `${stars(width, small ? 14 : 44, small ? 1 : .6)}${orb(at(.8))}${small ? '' : `<g style="opacity:var(--o-clouds)">${clouds}</g>`}
<path transform="translate(0 60) scale(${stretch} 1.5)" d="${FAR_HILLS}" fill="var(--o-hill1)"/>
<path transform="translate(${width} 60) scale(${-stretch} 1.25)" d="${NEAR_HILLS}" fill="var(--o-hill2)"/>
<path transform="translate(0 78) scale(${stretch} .95)" d="${NEAR_HILLS}" fill="var(--o-hill3)"/>
<path d="M0 113Q${at(.24)} 99 ${at(.5)} 108T${width} 105V${height}H0Z" fill="url(#o-meadow)"/>${bands}
${lake(lakeX, lakeY, small ? .7 : height / 300)}${small ? '' : tufts(width, height, lakeX, lakeY)}`
}

export const SMALL = { width: 470, height: 262 }

/* ---- prijelazi boja ---- */

const stops = (...list: [offset: number, color: string, opacity?: number][]) =>
  list.map(([offset, color, opacity = 1]) => `<stop offset="${offset}" stop-color="var(--o-${color})" stop-opacity="${opacity}"/>`).join('')
const linear = (id: string, direction: string, body: string) => `<linearGradient id="o-${id}" ${direction}>${body}</linearGradient>`
const radial = (id: string, position: string, body: string) => `<radialGradient id="o-${id}" ${position}>${body}</radialGradient>`

const gradients = [
  linear('trunk', 'x2="1"', stops([0, 'trunk1'], [1, 'trunk2'])),
  ...PLANTS.map((_, i) => linear(`c${i + 1}`, 'x1=".15" y1="0" x2=".8" y2="1"', stops([0, `l${i + 1}`], [.45, `m${i + 1}`], [1, `d${i + 1}`]))),
  linear('meadow', 'x2="0" y2="1"', stops([0, 'meadow1'], [.45, 'meadow2'], [1, 'meadow3'])),
  radial('halo', '', stops([0, 'light', .7], [.4, 'light', .22], [1, 'light', 0])),
  linear('water', 'x1=".1" x2=".7" y2="1"', stops([0, 'water1'], [1, 'water2'])),
  linear('cloud-fill', 'x2="0" y2="1"', stops([0, 'cloud', .95], [1, 'cloud', 0])),
  radial('shadow', '', stops([0, 'shadow', .5], [1, 'shadow', 0])),
  radial('glow', '', stops([0, 'glow', .95], [.55, 'glow', .45], [1, 'glow', 0])),
].join('')

/** Sadržaj jednog skrivenog <defs>; biljke, oblaci i mala livada odande se crtaju kroz <use>. */
export const MEADOW_DEFS = `${gradients}${plants}${sprout}
<g id="o-cloud" fill="url(#o-cloud-fill)"><ellipse cx="78" cy="46" rx="86" ry="13"/><ellipse cx="50" cy="35" rx="34" ry="17"/><ellipse cx="88" cy="27" rx="33" ry="23"/><ellipse cx="121" cy="38" rx="27" ry="14"/></g>
<g id="o-small">${landscape(SMALL.width, SMALL.height, true)}</g>`
