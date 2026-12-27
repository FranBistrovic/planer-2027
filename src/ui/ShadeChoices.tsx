import type { Shade } from '../data/types'
import { Choices } from './Choices'
import { Icon } from './icons'

const SHADES: Shade[] = [1, 2, 3, 4, 5, 6]

/** Nijansa za novi zapis, redom kroz svih šest. */
export const nextShade = (count: number) => SHADES[count % SHADES.length]

export function ShadeChoices({ legend, value, onChange }: { legend: string; value: Shade; onChange: (shade: Shade) => void }) {
  return (
    <Choices
      legend={legend}
      name="nijansa"
      swatch
      value={value}
      onChange={onChange}
      choices={SHADES.map((n) => ({
        value: n,
        label: `Nijansa ${n} od 6`,
        content: <Icon name="check" />,
        style: { background: `var(--n${n})`, color: `var(--g${n})` },
      }))}
    />
  )
}
