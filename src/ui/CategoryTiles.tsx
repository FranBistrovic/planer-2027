import type { Category } from '../data/types'
import { CategoryIcon } from './CategoryIcon'

export type TileCategory = Pick<Category, 'id' | 'name' | 'icon' | 'shade'>

interface Props {
  legend: string
  categories: TileCategory[]
  value: string | undefined
  onChange: (id: string) => void
}

/** Izbor kategorije jednim dodirom. */
export function CategoryTiles({ legend, categories, value, onChange }: Props) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 text-[15px] text-muted">{legend}</legend>
      <div className="money-tiles">
        {categories.map(({ id, name, icon, shade }) => (
          <label key={id}>
            <input type="radio" name="kategorija" checked={id === value} onChange={() => onChange(id)} />
            <CategoryIcon icon={icon} shade={shade} />
            <span className="w-full">{name}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
