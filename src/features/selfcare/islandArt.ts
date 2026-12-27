/**
 * Vlastiti crtež otoka i biljaka. Oblici nastaju jednom, iz stalnih sjemena, pa su
 * uvijek isti; ekran ih zatim samo ponavlja kroz <use>. Boje su u tokens.css (--o-*).
 */
type Point = readonly [x: number, y: number]
type Oval = readonly [x: number, y: number, rx: number, ry: number]
type Branch = readonly [x: number, y: number, from: number, width: number]
type Random = () => number

export function randomFrom(seed: number): Random {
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
  /** Pojednostavljena krošnja za male otoke u prikazu godine. */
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

/* ---- otok ---- */

const topEdge = (() => {
  const random = randomFrom(11)
  return times(28, (i): Point => {
    const angle = (i / 28) * TURN
    const scale = 1 + (random() - .5) * .045
    return [470 + Math.cos(angle) * 446 * scale, 272 + Math.sin(angle) * (Math.sin(angle) > 0 ? 205 : 196) * scale]
  })
})()
const frontEdge = topEdge.slice(0, 15)

/** Trava koja visi preko prednjeg ruba. */
const fringe = (() => {
  const random = randomFrom(5)
  const points: Point[] = []
  for (let i = 0; i < frontEdge.length - 1; i++) {
    const [a, b] = [frontEdge[i], frontEdge[i + 1]]
    for (let j = 0; j < 5; j++) {
      const drop = j % 2 ? 7 + random() * 7 : 14 + random() * 13
      points.push([a[0] + ((b[0] - a[0]) * j) / 5, a[1] + ((b[1] - a[1]) * j) / 5 + drop])
    }
  }
  points.push(frontEdge.at(-1)!)
  return `${curve(points, false)}Z`
})()

const SOIL: Point[] = [
  [62, 300], [84, 352], [118, 392], [136, 436], [176, 452], [204, 508], [268, 528], [312, 582], [372, 592], [424, 646],
  [476, 618], [528, 636], [582, 584], [648, 570], [692, 512], [756, 494], [792, 436], [824, 410], [862, 356], [882, 300],
]
const soilPath = `${curve(SOIL, false)}L800 250H140Z`

const soilDetails = (() => {
  const random = randomFrom(21)
  let art = ''
  for (let i = 1; i < SOIL.length - 1; i++) {
    const [x, y] = SOIL[i]
    const [nx, ny] = SOIL[i + 1]
    const top = 300 + (y - 300) * .18 + Math.sqrt(Math.max(0, 1 - ((x - 470) / 446) ** 2)) * 120
    art += `<path d="M${round(470 + (x - 470) * 1.01)} ${round(top)}L${x} ${y}L${nx} ${ny}Z" fill="var(--o-soil${i % 2 ? 3 : 1})" opacity="${i % 2 ? .3 : .22}"/>`
  }
  for (const [y, width] of [[372, .94], [430, .76], [492, .55], [552, .34]]) {
    const layer = times(13, (i): Point => {
      const u = i / 6 - 1
      return [470 + u * 446 * width, y + Math.sqrt(1 - (u * .9) ** 2) * 62 - 20 + (random() - .5) * 14]
    })
    art += `<path d="${curve(layer, false)}" fill="none" stroke="var(--o-strata)" stroke-width="${round(2 + random() * 2)}" opacity=".5"/>`
  }
  for (let i = 0; i < 22; i++) {
    const x = 150 + random() * 640
    const y = 470 + random() * 110
    if (y > 640 - (Math.abs(x - 470) / 400) * 330) continue
    art += `<path d="${blob([x, y, 5 + random() * 9, 3 + random() * 6], 7, .2, random)}" fill="var(--o-stone1)" opacity=".5"/>`
  }
  art += `<path d="${curve([...SOIL.slice(9), [560, 300]])}" fill="url(#o-side)"/>`
  for (const [x, y, l, d] of [[170, 430, 58, -10], [262, 476, 70, 8], [388, 492, 86, -12], [742, 452, 64, 10], [812, 410, 50, -6]]) {
    art += `<path d="M${x} ${y}q${d} ${l * .4} ${d * .3} ${l * .7}t${d * .5} ${l * .3}M${x + 1} ${y + l * .35}q${-d} ${l * .15} ${-d * 1.3} ${l * .35}" fill="none" stroke="var(--o-root)" stroke-width="2" stroke-linecap="round" opacity=".7"/>`
  }
  return art
})()

const [meadow, tufts] = (() => {
  const random = randomFrom(3)
  const patches = times(9, (i) => {
    const angle = random() * TURN
    const distance = Math.sqrt(random()) * .74
    const oval: Oval = [470 + Math.cos(angle) * 400 * distance, 266 + Math.sin(angle) * 170 * distance, 46 + random() * 60, 12 + random() * 16]
    return `<path d="${blob(oval, 9, .16, random)}" fill="var(--o-grass${i % 2 ? 1 : 3})" opacity=".42"/>`
  }).join('')
  let grass = ''
  for (let i = 0; i < 120; i++) {
    const angle = random() * TURN
    const distance = Math.sqrt(random()) * .95
    const x = round(470 + Math.cos(angle) * 425 * distance)
    const y = round(272 + Math.sin(angle) * 186 * distance)
    if (((x - 600) / 118) ** 2 + ((y - 376) / 50) ** 2 < 1) continue
    const h = 4 + random() * 5
    const [low, high] = [round(-h * .6), round(-h * .8)]
    grass += `<path d="M${round(x - 3)} ${y}q-1 ${low} -3 ${high}M${x} ${y}v${round(-h)}M${round(x + 3)} ${y}q1 ${low} 3 ${high}" opacity="${round(.35 + random() * .35)}"/>`
    if (i % 5 === 0) grass += `<circle cx="${round(x + 7)}" cy="${round(y - 4)}" r="1.9" fill="var(--o-flower)" stroke="none"/>`
  }
  return [patches, `<g stroke="var(--o-tuft)" stroke-width="1.2" stroke-linecap="round" fill="none">${grass}</g>`]
})()

const lake = `<path d="M574 408C580 440 578 462 580 482C582 530 578 566 586 604H624C630 566 626 530 628 482C630 462 626 440 632 408Z" fill="url(#o-fall)"/>
<path d="M592 440C594 500 592 540 597 580M606 440C606 490 610 530 607 590M618 446C616 500 620 530 616 566" stroke="var(--o-shine)" stroke-width="1.6" fill="none" opacity=".45" stroke-linecap="round"/>
<path d="${blob([600, 376, 116, 46], 14, .05, randomFrom(8))}" fill="var(--o-shore)"/>
<path d="${blob([600, 373, 106, 39], 14, .05, randomFrom(8))}" fill="url(#o-water)"/>
<path d="M520 362q26 -6 52 0M548 378q34 -6 70 1M632 366q22 -5 44 0M584 394q24 -4 46 0" stroke="var(--o-shine)" stroke-width="2" stroke-linecap="round" fill="none" opacity=".5"/>
<g fill="var(--o-stone2)"><ellipse cx="497" cy="391" rx="11" ry="6"/><ellipse cx="511" cy="397" rx="7" ry="4.5"/><ellipse cx="703" cy="386" rx="10" ry="6"/><ellipse cx="692" cy="393" rx="6" ry="4"/></g>
<path d="M690 362q-2 -16 -7 -24M695 363q0 -18 1 -30M700 364q3 -14 8 -21M506 366q-3 -12 -8 -18M511 364q0 -14 1 -23" stroke="var(--o-reed)" stroke-width="1.8" stroke-linecap="round" fill="none"/>`

/* ---- prijelazi boja ---- */

const stops = (...list: [offset: number, color: string, opacity?: number][]) =>
  list.map(([offset, color, opacity = 1]) => `<stop offset="${offset}" stop-color="var(--o-${color})" stop-opacity="${opacity}"/>`).join('')
const linear = (id: string, direction: string, body: string) => `<linearGradient id="o-${id}" ${direction}>${body}</linearGradient>`
const radial = (id: string, position: string, body: string) => `<radialGradient id="o-${id}" ${position}>${body}</radialGradient>`

const gradients = [
  linear('trunk', 'x2="1"', stops([0, 'trunk1'], [1, 'trunk2'])),
  ...PLANTS.map((_, i) => linear(`c${i + 1}`, 'x1=".15" y1="0" x2=".8" y2="1"', stops([0, `l${i + 1}`], [.45, `m${i + 1}`], [1, `d${i + 1}`]))),
  radial('grass', 'cx=".42" cy=".3" r=".8"', stops([0, 'grass1'], [.55, 'grass2'], [1, 'grass3'])),
  linear('soil', 'x2="0" y2="1"', stops([0, 'soil1'], [.5, 'soil2'], [1, 'soil3'])),
  linear('side', 'x2="1"', stops([0, 'soil3', 0], [1, 'soil3', .55])),
  linear('water', 'x1=".1" x2=".7" y2="1"', stops([0, 'water1'], [1, 'water2'])),
  linear('fall', 'x2="0" y2="1"', stops([0, 'water1'], [1, 'water1', 0])),
  linear('cloud-fill', 'x2="0" y2="1"', stops([0, 'cloud', .95], [1, 'cloud', 0])),
  radial('shadow', '', stops([0, 'shadow', .5], [1, 'shadow', 0])),
  radial('glow', '', stops([0, 'glow', .95], [.55, 'glow', .45], [1, 'glow', 0])),
].join('')

/** Sadržaj jednog skrivenog <defs>; otok, biljke i oblaci odande se crtaju kroz <use>. */
export const ISLAND_DEFS = `${gradients}<clipPath id="o-soil-clip"><path d="${soilPath}"/></clipPath>
<g id="o-land"><path d="${soilPath}" fill="url(#o-soil)"/><g clip-path="url(#o-soil-clip)">${soilDetails}</g>
<path d="${fringe}" fill="var(--o-grass4)"/><path d="${curve(topEdge)}" fill="url(#o-grass)"/>
<path d="${curve(frontEdge, false)}" fill="none" stroke="var(--o-grass1)" stroke-width="2.5" opacity=".75"/>${meadow}${lake}</g>
<g id="o-tufts">${tufts}</g>${plants}${sprout}
<g id="o-cloud" fill="url(#o-cloud-fill)"><ellipse cx="78" cy="46" rx="86" ry="13"/><ellipse cx="50" cy="35" rx="34" ry="17"/><ellipse cx="88" cy="27" rx="33" ry="23"/><ellipse cx="121" cy="38" rx="27" ry="14"/></g>`
