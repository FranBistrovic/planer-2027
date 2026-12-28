import type { Page } from '@playwright/test'
import { PNG } from 'pngjs'

type Rgb = [number, number, number]

const LINEAR = Array.from({ length: 256 }, (_, v) => {
  const c = v / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
})
const luminance = ([r, g, b]: Rgb) => 0.2126 * LINEAR[r] + 0.7152 * LINEAR[g] + 0.0722 * LINEAR[b]

const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)

/** Traženi kontrast običnog teksta. */
const ENOUGH = 4.5

/** Najmanji kontrast svakog teksta, ili samo zadanih, prema stvarno iscrtanoj pozadini ispod njega. */
export async function textContrasts(page: Page, only?: string[]) {
  const texts = await page.evaluate((only) => {
    const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    const found: { text: string; rgb: [number, number, number]; x: number; y: number; w: number; h: number }[] = []
    while (walker.nextNode()) {
      const node = walker.currentNode
      const element = node.parentElement!
      if (only && !only.includes(node.textContent!.trim())) continue
      if (!node.textContent!.trim() || element.closest('script, style') || !element.checkVisibility()) continue
      const range = document.createRange()
      range.selectNodeContents(node)
      canvas.fillStyle = getComputedStyle(element).color
      canvas.fillRect(0, 0, 1, 1)
      const [r, g, b] = canvas.getImageData(0, 0, 1, 1).data
      // Odrezani dio teksta ne vidi se, pa se ne mjeri ono što stoji na njegovu mjestu.
      const clips: DOMRect[] = []
      for (let e: Element | null = element; e; e = e.parentElement) {
        if (getComputedStyle(e).overflowX === 'hidden') clips.push(e.getBoundingClientRect())
      }
      for (const box of range.getClientRects()) {
        const x = Math.max(box.left, ...clips.map((c) => c.left))
        const y = Math.max(box.top, ...clips.map((c) => c.top))
        const w = Math.min(box.right, ...clips.map((c) => c.right)) - x
        const h = Math.min(box.bottom, ...clips.map((c) => c.bottom)) - y
        if (w > 0 && h > 0) found.push({ text: node.textContent!.trim(), rgb: [r, g, b], x, y, w, h })
      }
    }
    return found
  }, only)
  const inColor = async (color: string) => {
    const style = await page.addStyleTag({ content: `* { color: ${color} !important; transition: none !important }` })
    const png = PNG.sync.read(await page.screenshot({ scale: 'css' }))
    await style.evaluate((e) => (e as Element).remove())
    return png
  }
  const png = await inColor('transparent')

  /** Najmanji kontrast na pikselima pravokutnika koji prolaze `counts`. */
  const worstOf = ({ rgb, x, y, w, h }: (typeof texts)[number], counts: (i: number) => boolean) => {
    const ink = luminance(rgb)
    let worst = Infinity
    for (let py = Math.max(0, Math.ceil(y)); py < Math.min(png.height, y + h); py++) {
      for (let px = Math.max(0, Math.ceil(x)); px < Math.min(png.width, x + w); px++) {
        const i = (py * png.width + px) * 4
        if (counts(i)) worst = Math.min(worst, contrast(ink, luminance([png.data[i], png.data[i + 1], png.data[i + 2]])))
      }
    }
    return worst
  }
  const whole = texts.map((t) => worstOf(t, () => true))
  if (whole.every((worst) => worst >= ENOUGH)) return texts.map(({ text }, k) => ({ text, worst: whole[k] }))

  // Uglovi pravokutnika oko broja u krugu nisu ispod slova, pa se sporni tekst mjeri samo
  // ondje gdje slova stvarno jesu: gdje se crni i bijeli tekst razlikuju, kakva god bila pozadina.
  const black = await inColor('black')
  const white = await inColor('white')
  const isInk = (i: number) => Math.abs(white.data[i] - black.data[i]) > 48
  return texts.map((t, k) => {
    const worst = whole[k] >= ENOUGH ? whole[k] : worstOf(t, isInk)
    // Bez ijednog nađenog slova vrijedi cijeli pravokutnik.
    return { text: t.text, worst: worst === Infinity ? whole[k] : worst }
  })
}

/** Okviri elemenata na snimci. Snimka cijele stranice počinje od njezina vrha, a ne od vrha prozora. */
const boxes = (page: Page, selector: string, fullPage: boolean) =>
  page.locator(selector).evaluateAll((all, fullPage) => all.map((e) => {
    const { left, right, top, bottom } = e.getBoundingClientRect()
    const offset = fullPage ? scrollY : 0
    return { left, right, top: top + offset, bottom: bottom + offset }
  }), fullPage)

/** Crteži voćnjaka, jedino mjesto s prigušenom zelenom. */
export const orchardBoxes = (page: Page, fullPage = false) => boxes(page, '.orchard-art', fullPage)

/** Vlastite slike korica i želja smiju biti bilo koje boje. */
export const photoBoxes = (page: Page, fullPage = false) => boxes(page, '.cover-photo, .wish-photo, .poster-photo', fullPage)

/** Ondje boja izvan ljubičaste smije biti samo prigušena. */
const MUTED = 45

/** Zasićeni pikseli izvan ljubičastog raspona nijansi. */
export function nonPurplePixels(screenshot: Buffer, muted: Awaited<ReturnType<typeof orchardBoxes>> = [], photos: typeof muted = []) {
  const png = PNG.sync.read(screenshot)
  const bad = new Set<string>()
  for (let i = 0; i < png.data.length; i += 4) {
    const [r, g, b] = [png.data[i], png.data[i + 1], png.data[i + 2]]
    const max = Math.max(r, g, b)
    const chroma = max - Math.min(r, g, b)
    if (chroma <= 12) continue
    const x = (i / 4) % png.width
    const y = Math.floor(i / 4 / png.width)
    const inside = (areas: typeof muted) => areas.some((b) => x >= b.left - 1 && x <= b.right && y >= b.top - 1 && y <= b.bottom)
    if (inside(photos) || (chroma <= MUTED && inside(muted))) continue
    const sector = max === r ? ((g - b) / chroma + 6) % 6 : max === g ? (b - r) / chroma + 2 : (r - g) / chroma + 4
    const hue = sector * 60
    if (hue < 243 || hue > 285) bad.add(`rgb(${r} ${g} ${b})`)
  }
  return [...bad]
}
