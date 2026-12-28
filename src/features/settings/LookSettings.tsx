import { useEffect, useState } from 'react'
import { saveLook, useSettings, type Look } from '../../data/settings'
import type { Theme } from '../../data/types'
import { Choices } from '../../ui/Choices'
import { saved } from '../../ui/toast'

const THEMES: { value: Theme; content: string }[] = [
  { value: 'sustav', content: 'Sustav' }, { value: 'svijetla', content: 'Svijetla' }, { value: 'tamna', content: 'Tamna' },
]

export function LookSettings() {
  const settings = useSettings()
  // Izbor se vidi odmah i vrijedi dok ga baza ne potvrdi; ranija objava starih postavki ne smije ga vratiti.
  const [chosen, setChosen] = useState<Partial<Look>>({})
  useEffect(() => {
    if (!settings) return
    setChosen(({ theme, reduceTransparency }) => ({
      ...(theme !== undefined && theme !== settings.theme && { theme }),
      ...(reduceTransparency !== undefined && reduceTransparency !== settings.reduceTransparency && { reduceTransparency }),
    }))
  }, [settings])
  if (!settings) return null
  const { theme, reduceTransparency } = { ...settings, ...chosen }

  async function choose(change: Partial<Look>) {
    setChosen((current) => ({ ...current, ...change }))
    if (!(await saved(saveLook(change)))) setChosen({})
  }

  return (
    <section aria-labelledby="postavke-izgled" className="rounded-group bg-fill p-4 shadow-hairline">
      <h2 id="postavke-izgled" className="text-[17px]">Izgled</h2>
      <p className="mt-0.5 text-[15px] text-muted">Sustav prati svijetli ili tamni izgled uređaja.</p>
      <div className="mt-3 flex flex-wrap gap-x-8 gap-y-3">
        <Choices legend="Tema" name="tema" value={theme} onChange={(next) => void choose({ theme: next })} choices={THEMES} />
        <Choices
          legend="Prozirnost"
          name="prozirnost"
          value={reduceTransparency ? 'smanjena' : 'puna'}
          onChange={(value) => void choose({ reduceTransparency: value === 'smanjena' })}
          choices={[{ value: 'puna', content: 'Puna' }, { value: 'smanjena', content: 'Smanjena' }]}
        />
      </div>
    </section>
  )
}
