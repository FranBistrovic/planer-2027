import type { ReactNode, RefObject } from 'react'
import type { PlaceId } from '../../data/types'
import type { DateStr } from '../../domain/dates'
import { formatMoney } from '../../domain/money'
import { placeName } from '../../domain/places'
import { Choices } from '../../ui/Choices'
import { Field, inputClass } from '../../ui/Field'
import { openPicker } from '../../ui/openPicker'
import { MAX_DATE } from '../../ui/OptionalField'

export const AMOUNT_ERROR = 'Upiši iznos veći od nule, s najviše dvije decimale.'
/** Iznos kakav se upisuje, bez oznake valute. */
export const typedAmount = (cents: number) => formatMoney(cents).slice(0, -2)

interface AmountProps {
  input: RefObject<HTMLInputElement | null>
  label: string
  sign?: string
  value: string
  invalid: boolean
  /** Tipkovnica se otvara odmah. */
  focused?: boolean
  onChange: (value: string) => void
  children?: ReactNode
}

/** Veliko polje za iznos. */
export const AmountField = ({ input, label, sign, value, invalid, focused, onChange, children }: AmountProps) => (
  <div className="money-amount">
    {children}
    {sign && <span aria-hidden="true">{sign}</span>}
    <input
      ref={input}
      data-autofocus={focused || undefined}
      aria-label={label}
      aria-invalid={invalid}
      inputMode="decimal"
      autoComplete="off"
      placeholder="0,00"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
    <span aria-hidden="true">€</span>
  </div>
)

export const DateField = ({ value, onChange }: { value: DateStr; onChange: (value: DateStr) => void }) => (
  <Field label="Datum">
    {(id) => <input id={id} type="date" required max={MAX_DATE} className={inputClass} value={value} onClick={openPicker} onChange={(e) => onChange(e.target.value)} />}
  </Field>
)

export const NoteField = ({ value, onChange }: { value: string; onChange: (value: string) => void }) => (
  <Field label="Bilješka (neobavezno)">
    {(id) => <input id={id} className={inputClass} value={value} onChange={(e) => onChange(e.target.value)} autoComplete="off" />}
  </Field>
)

export const Problem = ({ children }: { children?: string }) => (children ? <p role="alert" className="font-medium">{children}</p> : null)

export type PlaceOrNone = PlaceId | 'none'

interface PlaceProps<T> {
  legend: string
  /** Razlikuje dva izbora u istom obrascu. */
  name?: string
  places: PlaceId[]
  value: T | undefined
  onChange: (value: T) => void
}

export const PlaceChoice = ({ legend, name = 'mjesto', places, value, onChange }: PlaceProps<PlaceId>) => (
  <Choices legend={legend} name={name} value={value} onChange={onChange} choices={places.map((id) => ({ value: id, content: placeName(id) }))} />
)

/** Uz mjesta nudi i "Ne mijenjaj stanje". */
export const PlaceOrNoneChoice = ({ legend, places, value, onChange }: PlaceProps<PlaceOrNone>) => (
  <Choices
    legend={legend} name="mjesto" value={value} onChange={onChange}
    choices={[...places.map((id) => ({ value: id as PlaceOrNone, content: placeName(id) })), { value: 'none' as const, content: 'Ne mijenjaj stanje' }]}
  />
)
export const placeOrNone = (value: PlaceOrNone): PlaceId | undefined => (value === 'none' ? undefined : value)
