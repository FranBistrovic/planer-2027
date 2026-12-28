import type { CSSProperties, ReactNode } from 'react'

export interface Choice<T> {
  value: T
  /** Vidljiv sadržaj; ako nije tekst, treba i `label`. */
  content: ReactNode
  label?: string
  style?: CSSProperties
}

const optionClass =
  'relative grid min-h-[46px] min-w-[46px] cursor-pointer place-items-center rounded-button bg-input shadow-hairline has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring'
const accentClass = 'has-checked:bg-accent has-checked:text-on-accent'
const inputClass = 'absolute inset-0 size-full cursor-pointer appearance-none opacity-0'

interface Props<T> {
  legend: string
  name: string
  choices: Choice<T>[]
  value: T | undefined
  onChange: (value: T) => void
  /** Vlastita boja izbora (npr. nijansa) umjesto naglaska na odabranom. */
  swatch?: boolean
  /** Svi izbori u jednom retku, jednake širine. */
  even?: boolean
  children?: ReactNode
}

/** Izbor jedne mogućnosti dodirom (radio gumbi). */
export function Choices<T extends string | number>({ legend, name, choices, value, onChange, swatch, even, children }: Props<T>) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 text-[15px] text-muted">{legend}</legend>
      <div className={even ? 'grid auto-cols-fr grid-flow-col gap-[7px]' : 'flex flex-wrap items-center gap-[7px]'}>
        {choices.map((c) => (
          <label
            key={c.value}
            style={c.style}
            className={`${optionClass} ${
              swatch ? '*:[svg]:pointer-events-none *:[svg]:opacity-0 has-checked:*:[svg]:opacity-100' : `${accentClass} ${even ? 'px-1 py-2' : 'px-3'}`
            }`}
          >
            <input
              type="radio"
              name={name}
              aria-label={c.label}
              checked={c.value === value}
              onChange={() => onChange(c.value)}
              className={inputClass}
            />
            {c.content}
          </label>
        ))}
        {children}
      </div>
    </fieldset>
  )
}

interface MultiProps<T> extends Pick<Props<T>, 'legend' | 'choices'> {
  values: T[]
  /** Odabrane vrijednosti, uvijek redom kojim su ponuđene. */
  onChange: (values: T[]) => void
}

/** Izbor više mogućnosti dodirom. */
export function MultiChoices<T extends string | number>({ legend, choices, values, onChange }: MultiProps<T>) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 text-[15px] text-muted">{legend}</legend>
      <div className="flex flex-wrap items-center gap-[7px]">
        {choices.map((c) => (
          <label key={c.value} className={`${optionClass} ${accentClass} px-3`}>
            <input
              type="checkbox"
              aria-label={c.label}
              checked={values.includes(c.value)}
              onChange={(e) => onChange(choices.map((o) => o.value).filter((v) => (v === c.value ? e.target.checked : values.includes(v))))}
              className={inputClass}
            />
            {c.content}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
