import { useEffect } from 'react'
import { useSettings, type Look } from '../data/settings'

/** Isti ključ čita skripta u index.html, da se izabrana tema vidi prije učitavanja baze. */
const KEY = 'planer-2027:izgled'
const THEMES = { sustav: undefined, svijetla: 'light', tamna: 'dark' } as const

const bars = [...document.querySelectorAll<HTMLMetaElement>('meta[name=theme-color]')]
const [light, dark] = bars.map((m) => m.content)

function apply({ theme, reduceTransparency }: Look) {
  const root = document.documentElement
  const chosen = THEMES[theme]
  if (chosen) root.dataset.theme = chosen
  else delete root.dataset.theme
  root.toggleAttribute('data-solid', reduceTransparency)
  bars.forEach((bar, i) => { bar.content = chosen ? { light, dark }[chosen] : [light, dark][i] })
  try {
    if (chosen || reduceTransparency) localStorage.setItem(KEY, JSON.stringify({ theme: chosen, solid: reduceTransparency }))
    else localStorage.removeItem(KEY)
  } catch {
    // Izbor je i dalje u bazi; tema se tada primijeni tek nakon njezina učitavanja.
  }
}

/** Primjenjuje spremljenu temu i prozirnost, i nakon uvoza kopije. */
export function useLook() {
  const settings = useSettings()
  const { theme, reduceTransparency } = settings ?? {}
  useEffect(() => {
    if (theme !== undefined && reduceTransparency !== undefined) apply({ theme, reduceTransparency })
  }, [theme, reduceTransparency])
}
