import type { Page } from '@playwright/test'
import { PNG } from 'pngjs'

type Rgb = [number, number, number]

const LINEAR = Array.from({ length: 256 }, (_, v) => {
  const c = v / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
})
const luminance = ([r, g, b]: Rgb) => 0.2126 * LINEAR[r] + 0.7152 * LINEAR[g] + 0.0722 * LINEAR[b]

const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)

/** Najmanji kontrast svakog teksta prema stvarno iscrtanoj pozadini ispod njega. */
export async function textContrasts(page: Page) {
  const texts = await page.evaluate(() => {
    const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    const found: { text: string; rgb: [number, number, number]; x: number; y: number; w: number; h: number }[] = []
    while (walker.nextNode()) {
      const node = walker.currentNode
      const element = node.parentElement!
      if (!node.textContent!.trim() || element.closest('script, style') || !element.checkVisibility()) continue
      const range = document.createRange()
      range.selectNodeContents(node)
      canvas.fillStyle = getComputedStyle(element).color
      canvas.fillRect(0, 0, 1, 1)
      const [r, g, b] = canvas.getImageData(0, 0, 1, 1).data
      for (const box of range.getClientRects()) {
        found.push({ text: node.textContent!.trim(), rgb: [r, g, b], x: box.x, y: box.y, w: box.width, h: box.height })
      }
    }
    return found
  })
  const style = await page.addStyleTag({ content: '* { color: transparent !important; transition: none !important }' })
  const png = PNG.sync.read(await page.screenshot({ scale: 'css' }))
  await style.evaluate((e) => (e as Element).remove())

  return texts.map(({ text, rgb, x, y, w, h }) => {
    const ink = luminance(rgb)
    let worst = Infinity
    for (let py = Math.max(0, Math.ceil(y)); py < Math.min(png.height, y + h); py++) {
      for (let px = Math.max(0, Math.ceil(x)); px < Math.min(png.width, x + w); px++) {
        const i = (py * png.width + px) * 4
        worst = Math.min(worst, contrast(ink, luminance([png.data[i], png.data[i + 1], png.data[i + 2]])))
      }
    }
    return { text, worst }
  })
}

/** Crteži voćnjaka, jedino mjesto s prigušenom zelenom. */
export const orchardBoxes = (page: Page) =>
  page.locator('.orchard-art').evaluateAll((all) => all.map((e) => {
    const { left, right, top, bottom } = e.getBoundingClientRect()
    return { left, right, top, bottom }
  }))

/** Ondje boja izvan ljubičaste smije biti samo prigušena. */
const MUTED = 45

/** Zasićeni pikseli izvan ljubičastog raspona nijansi. */
export function nonPurplePixels(screenshot: Buffer, muted: Awaited<ReturnType<typeof orchardBoxes>> = []) {
  const png = PNG.sync.read(screenshot)
  const bad = new Set<string>()
  for (let i = 0; i < png.data.length; i += 4) {
    const [r, g, b] = [png.data[i], png.data[i + 1], png.data[i + 2]]
    const max = Math.max(r, g, b)
    const chroma = max - Math.min(r, g, b)
    if (chroma <= 12) continue
    if (chroma <= MUTED && muted.length) {
      const x = (i / 4) % png.width
      const y = Math.floor(i / 4 / png.width)
      if (muted.some((b) => x >= b.left && x <= b.right && y >= b.top && y <= b.bottom)) continue
    }
    const sector = max === r ? ((g - b) / chroma + 6) % 6 : max === g ? (b - r) / chroma + 2 : (r - g) / chroma + 4
    const hue = sector * 60
    if (hue < 243 || hue > 285) bad.add(`rgb(${r} ${g} ${b})`)
  }
  return [...bad]
}
