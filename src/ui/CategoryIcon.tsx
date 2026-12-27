import type { Shade } from '../data/types'
import { categoryIconName, Icon } from './icons'

/** Uvijek stoji uz naziv kategorije, jer su nijanse slične. */
export function CategoryIcon({ icon, shade }: { icon: string; shade: Shade }) {
  return (
    <span
      className="grid size-8 flex-none place-items-center rounded-icon shadow-hairline"
      style={{ background: `var(--n${shade})`, color: `var(--g${shade})` }}
    >
      <Icon name={categoryIconName(icon)} className="size-[19px]" />
    </span>
  )
}
