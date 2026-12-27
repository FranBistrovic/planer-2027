import { Icon } from '../../ui/icons'

const FIVE = [1, 2, 3, 4, 5]
const star = (on: boolean) => (on ? 'fill-current' : '')

export const Stars = ({ rating }: { rating: number }) => (
  <span className="flex h-5 items-center gap-px text-accent">
    {FIVE.map((n) => <Icon key={n} name="star" className={`size-[15px] ${star(n <= rating)}`} />)}
  </span>
)

/** Ponovni dodir na istu ocjenu uklanja je. */
export function RatingInput({ rating = 0, onChange }: { rating: number | undefined; onChange: (rating: number | undefined) => void }) {
  return (
    <div role="group" aria-label="Ocjena" className="-ml-[9px] flex text-accent">
      {FIVE.map((n) => (
        <button
          key={n}
          type="button"
          aria-label={`Ocjena ${n} od 5`}
          aria-pressed={n === rating}
          onClick={() => onChange(n === rating ? undefined : n)}
          className="grid size-11 place-items-center rounded-button active:bg-active"
        >
          <Icon name="star" className={`size-[27px] ${star(n <= rating)}`} />
        </button>
      ))}
    </div>
  )
}
