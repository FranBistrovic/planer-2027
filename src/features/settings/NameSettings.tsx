import { useEffect, useState } from 'react'
import { saveName, useSettings } from '../../data/settings'
import { Button } from '../../ui/Button'
import { inputClass } from '../../ui/Field'
import { saved, showToast } from '../../ui/toast'

export function NameSettings() {
  const name = useSettings()?.name
  const [draft, setDraft] = useState<string>()
  // Spremljeno ili uvezeno ime zamjenjuje ono što je upisano u polju.
  useEffect(() => setDraft(undefined), [name])
  if (name === undefined) return null

  return (
    <section aria-labelledby="postavke-ime" className="rounded-group bg-fill p-4 shadow-hairline">
      <h2 id="postavke-ime" className="text-[17px]"><label htmlFor="ime">Ime za pozdrav</label></h2>
      <p id="ime-opis" className="mt-0.5 text-[15px] text-muted">Prikazuje se u pozdravu na ekranu Dan. Može ostati prazno.</p>
      <form
        className="mt-3 flex gap-2"
        onSubmit={async (e) => {
          e.preventDefault()
          const next = (draft ?? name).trim()
          setDraft(next)
          if (await saved(saveName(next))) showToast(next ? 'Ime je spremljeno' : 'Pozdrav je bez imena')
        }}
      >
        <input
          id="ime"
          aria-describedby="ime-opis"
          className={`${inputClass} max-w-[360px]`}
          value={draft ?? name}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={40}
          autoComplete="off"
          enterKeyHint="done"
        />
        <Button type="submit" className="px-4">Spremi</Button>
      </form>
    </section>
  )
}
