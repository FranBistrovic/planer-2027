import { useEffect } from 'react'

/** Manja razlika od ove je traka preglednika, a ne tipkovnica. */
const KEYBOARD = 120

/**
 * Safari pri otvaranju tipkovnice smanji samo vidljivi dio stranice. Obrazac preko
 * cijelog zaslona zato dobiva njegovu visinu (vidi styles/phone.css), pa polje i
 * "Spremi" ostaju iznad tipkovnice.
 */
export function useKeyboard(phone: boolean) {
  useEffect(() => {
    const view = window.visualViewport
    if (!phone || !view) return
    const { style } = document.documentElement
    const clear = () => { for (const name of ['--view', '--view-top', '--view-bottom']) style.removeProperty(name) }
    const update = () => {
      if (view.scale > 1.01 || document.documentElement.clientHeight - view.height < KEYBOARD) return clear()
      style.setProperty('--view', `${view.height}px`)
      style.setProperty('--view-top', `${view.offsetTop}px`)
      style.setProperty('--view-bottom', '0px')
      const field = document.activeElement
      if (field?.closest('dialog')) field.scrollIntoView({ block: 'nearest' })
    }
    update()
    view.addEventListener('resize', update)
    view.addEventListener('scroll', update)
    return () => {
      view.removeEventListener('resize', update)
      view.removeEventListener('scroll', update)
      clear()
    }
  }, [phone])
}
