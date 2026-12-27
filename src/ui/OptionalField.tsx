import { Field, inputClass } from './Field'
import { Icon } from './icons'

/** Preglednici inače primaju i godine s više od četiri znamenke. */
export const MAX_DATE = '9999-12-31'

interface Props {
  label: string
  clearLabel: string
  type: 'date' | 'time'
  value: string
  onChange: (value: string) => void
}

/** Neobavezno polje s gumbom za brisanje, jer ga birač na iPadu ne nudi uvijek. */
export function OptionalField({ label, clearLabel, type, value, onChange }: Props) {
  return (
    <Field label={label}>
      {(id) => (
        <div className="relative">
          <input
            id={id}
            type={type}
            max={type === 'date' ? MAX_DATE : undefined}
            className={`${inputClass} ${value ? '!pr-11' : ''}`}
            value={value}
            onChange={(e) => onChange(e.target.value)}
          />
          {value && (
            <button
              type="button"
              aria-label={clearLabel}
              onClick={() => onChange('')}
              className="absolute top-px right-0 grid size-11 place-items-center rounded-button text-muted active:bg-active"
            >
              <Icon name="close" className="size-[18px]" />
            </button>
          )}
        </div>
      )}
    </Field>
  )
}
