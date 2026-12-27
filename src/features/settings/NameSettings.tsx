import { useState } from 'react'
import { saveName, useSettings } from '../../data/settings'
import { Button } from '../../ui/Button'
import { inputClass } from '../../ui/Field'
import { saved, showToast } from '../../ui/toast'

export function NameSettings() {
  const name = useSettings()?.name
  // Upisano vrijedi dok se spremljeno ime ne promijeni, spremanjem ili uvozom.
  const [edit, setEdit] = useState<{ of: string; text: string }>()
  if (name === undefined) return null
  const text = edit?.of === name ? edit.text : name

  return (
    <section aria-labelledby="postavke-ime" className="rounded-group bg-fill p-4 shadow-hairline">
      <h2 id="postavke-ime" className="text-[17px]"><label htmlFor="ime">Ime za pozdrav</label></h2>
      <p id="ime-opis" className="mt-0.5 text-[15px] text-muted">Prikazuje se u pozdravu na Početnoj. Može ostati prazno.</p>
      <form
        className="mt-3 flex gap-2"
        onSubmit={async (e) => {
          e.preventDefault()
          const next = text.trim()
          setEdit({ of: name, text: next })
          if (await saved(saveName(next))) showToast(next ? 'Ime je spremljeno' : 'Pozdrav je bez imena')
        }}
      >
        <input
          id="ime"
          aria-describedby="ime-opis"
          className={`${inputClass} max-w-[360px]`}
          value={text}
          onChange={(e) => setEdit({ of: name, text: e.target.value })}
          maxLength={40}
          autoComplete="off"
          enterKeyHint="done"
        />
        <Button type="submit" className="px-4">Spremi</Button>
      </form>
    </section>
  )
}
