import { useState, type ReactNode } from 'react'
import { addName, knownNames, sameText } from '../../domain/cinema'
import type { Watched } from '../../data/types'
import type { DateStr } from '../../domain/dates'
import { plain } from '../../domain/search'
import { Button } from '../../ui/Button'
import { Field, inputClass } from '../../ui/Field'
import { Icon } from '../../ui/icons'
import { openPicker } from '../../ui/openPicker'
import { RatingInput } from '../library/Stars'
import { PLACES } from './PosterCover'

/** Neobavezan datum, najkasnije današnji, s prečacem za danas. */
export function ViewingDate({ value, today, onChange }: { value: string; today: DateStr; onChange: (date: string) => void }) {
  return (
    <Field label="Datum gledanja">
      {(id) => (
        <div className="flex gap-2">
          <input id={id} type="date" max={today} className={inputClass} value={value} onClick={openPicker} onChange={(e) => onChange(e.target.value)} />
          {value
            ? <Button aria-label="Ukloni datum" className="flex-none px-3" onClick={() => onChange('')}><Icon name="close" className="size-[18px]" /></Button>
            : <Button className="flex-none px-3.5 text-[15px]" onClick={() => onChange(today)}>Danas</Button>}
        </div>
      )}
    </Field>
  )
}

export const RatingField = (props: Parameters<typeof RatingInput>[0]) => (
  <div>
    <p className="text-[15px] text-muted">Ocjena</p>
    <RatingInput {...props} />
  </div>
)

const Chip = ({ on = false, onClick, children }: { on?: boolean; onClick: () => void; children: ReactNode }) => (
  <button
    type="button"
    aria-pressed={on}
    onClick={onClick}
    className="inline-flex min-h-[46px] min-w-[46px] items-center justify-center gap-[7px] rounded-button px-3 text-left wrap-anywhere bg-input shadow-hairline aria-pressed:bg-accent aria-pressed:text-on-accent"
  >
    {children}
  </button>
)

/** Ponovni dodir uklanja izbor, jer je neobavezan. */
export function PlaceField({ value, onChange }: { value: Watched['place']; onChange: (place: Watched['place']) => void }) {
  return (
    <div role="group" aria-label="Gdje">
      <p className="mb-1.5 text-[15px] text-muted">Gdje</p>
      <div className="grid grid-cols-2 gap-[7px]">
        {(['cinema', 'home'] as const).map((place) => (
          <Chip key={place} on={place === value} onClick={() => onChange(place === value ? undefined : place)}>
            <Icon name={PLACES[place].icon} className="size-[19px]" />{PLACES[place].name}
          </Chip>
        ))}
      </div>
    </div>
  )
}

export interface Company {
  alone: boolean
  names: string[]
  /** Upisano, a još nepotvrđeno ime; sprema se zajedno s obrascem. */
  typed: string
}

/** Najviše ponuđenih imena odjednom; ostala se nađu upisivanjem. */
const OFFERED = 8

export function useCompany(item: Watched | undefined, all: Watched[]) {
  const [company, setCompany] = useState<Company>({ alone: !!item?.alone, names: item?.companions ?? [], typed: '' })
  const known = knownNames(all)
  return { company, setCompany, known, names: addName(company.names, company.typed, known) }
}

export function CompanyField({ company, setCompany, known, names: withTyped }: ReturnType<typeof useCompany>) {
  const { alone, names, typed } = company
  const searching = !!typed.trim()
  const confirm = () => setCompany({ alone: false, names: withTyped, typed: '' })
  const toggle = (name: string) =>
    setCompany({ alone: false, names: names.includes(name) ? names.filter((n) => n !== name) : [...names, name], typed: '' })
  const offered = known.filter((n) => !names.some((chosen) => sameText(chosen, n)) && plain(n).includes(plain(typed.trim()))).slice(0, OFFERED)
  return (
    <div>
      <Field label="S kim">
        {(id) => (
          <div className="flex gap-2">
            <input
              id={id}
              className={`${inputClass} placeholder:text-muted placeholder:opacity-100`}
              placeholder="Upiši ime"
              autoComplete="off"
              autoCapitalize="words"
              enterKeyHint="done"
              value={typed}
              onChange={(e) => setCompany({ ...company, typed: e.target.value })}
              // Enter potvrđuje ime, a ne cijeli obrazac.
              onKeyDown={(e) => { if (e.key === 'Enter' && searching) { e.preventDefault(); confirm() } }}
            />
            {searching && <Button className="flex-none px-3.5 text-[15px]" onClick={confirm}>Dodaj</Button>}
          </div>
        )}
      </Field>
      <div role="group" aria-label="Izbor imena" className="mt-2 flex flex-wrap gap-[7px]">
        {!searching && <Chip on={alone} onClick={() => setCompany({ alone: !alone, names: [], typed: '' })}>Sama</Chip>}
        {names.map((n) => <Chip key={n} on onClick={() => toggle(n)}>{n}<Icon name="check" className="size-4" /></Chip>)}
        {offered.map((n) => <Chip key={n} onClick={() => toggle(n)}>{n}</Chip>)}
      </div>
    </div>
  )
}
