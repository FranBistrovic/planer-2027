import { useState } from 'react'
import { Icon } from './icons'

interface Props {
  checked: boolean
  label: string
  onChange: (checked: boolean) => void
}

/** Okrugla kvačica s dodirnom površinom od 44 px. */
export function Checkmark({ checked, label, onChange }: Props) {
  // Animira se samo dodir, ne i učitavanje već gotovih obaveza.
  const [touched, setTouched] = useState(false)
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={() => {
        setTouched(true)
        onChange(!checked)
      }}
      className="grid size-11 flex-none place-items-center"
    >
      <span
        className={`grid size-[22px] place-items-center rounded-full border-[1.5px] text-on-accent transition-[background-color,border-color] duration-200 ${
          checked ? `border-accent bg-accent ${touched ? 'animate-pop' : ''}` : 'border-muted'
        }`}
      >
        {checked && <Icon name="check" className="size-3.5 stroke-[2.6]" />}
      </span>
    </button>
  )
}
