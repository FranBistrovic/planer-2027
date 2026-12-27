import { useId, type ReactNode } from 'react'

/** Zajednički izgled polja za unos u dijalozima. */
export const inputClass =
  'block min-h-[46px] w-full min-w-0 appearance-none rounded-button border border-field bg-transparent px-3.5 py-2.5 text-[16px] [&::-webkit-date-and-time-value]:text-left [&::-webkit-inner-spin-button]:appearance-none'

/** Traži barem jedan znak koji nije razmak. */
export const NOT_BLANK = '.*\\S.*'

export function Field({ label, children }: { label: string; children: (id: string) => ReactNode }) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[15px] text-muted">{label}</label>
      {children(id)}
    </div>
  )
}
