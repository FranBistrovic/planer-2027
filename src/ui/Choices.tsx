import type { CSSProperties, ReactNode } from 'react'

export interface Choice<T> {
  value: T
  /** Vidljiv sadržaj; ako nije tekst, treba i `label`. */
  content: ReactNode
  label?: string
  style?: CSSProperties
}

interface Props<T> {
  legend: string
  name: string
  choices: Choice<T>[]
  value: T | undefined
  onChange: (value: T) => void
  /** Vlastita boja izbora (npr. nijansa) umjesto naglaska na odabranom. */
  swatch?: boolean
  children?: ReactNode
}

/** Izbor jedne mogućnosti dodirom (radio gumbi). */
export function Choices<T extends string | number>({ legend, name, choices, value, onChange, swatch, children }: Props<T>) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 text-[15px] text-muted">{legend}</legend>
      <div className="flex flex-wrap items-center gap-[7px]">
        {choices.map((c) => (
          <label
            key={c.value}
            style={c.style}
            className={`relative grid min-h-[46px] min-w-[46px] cursor-pointer place-items-center rounded-button shadow-hairline has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring ${
              swatch ? '*:[svg]:pointer-events-none *:[svg]:opacity-0 has-checked:*:[svg]:opacity-100' : 'px-3 has-checked:bg-accent has-checked:text-on-accent'
            }`}
          >
            <input
              type="radio"
              name={name}
              aria-label={c.label}
              checked={c.value === value}
              onChange={() => onChange(c.value)}
              className="absolute inset-0 size-full cursor-pointer appearance-none opacity-0"
            />
            {c.content}
          </label>
        ))}
        {children}
      </div>
    </fieldset>
  )
}
