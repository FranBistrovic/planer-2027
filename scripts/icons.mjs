// Izrađuje PNG ikone iz public/calendar.svg.
import { readFile } from 'node:fs/promises'
import { chromium } from '@playwright/test'

const svg = await readFile('public/calendar.svg', 'utf8')
const browser = await chromium.launch()
for (const [name, size] of [['calendar-touch-180', 180], ['calendar-192', 192], ['calendar-512', 512]]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } })
  await page.setContent(`<style>body{margin:0}svg{display:block;width:100vw;height:100vh}</style>${svg}`)
  await page.screenshot({ path: `public/${name}.png` })
  await page.close()
}
await browser.close()
