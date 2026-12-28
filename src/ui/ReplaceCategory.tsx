import { useState, type ReactNode } from 'react'
import { CategoryTiles, type TileCategory } from './CategoryTiles'
import { DialogActions } from './DialogActions'

interface Props {
  /** Što se seli. */
  children: ReactNode
  choices: TileCategory[]
  onCancel: () => void
  onSubmit: (id: string) => Promise<void>
}

/** Izbor zamjenske kategorije prije brisanja one koja nije prazna. */
export function ReplaceCategory({ children, choices, onCancel, onSubmit }: Props) {
  const [id, setId] = useState<string>()
  const [error, setError] = useState(false)
  return (
    <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); if (id) void onSubmit(id); else setError(true) }}>
      <p>{children} Ostaju sačuvani i prelaze u kategoriju koju odabereš.</p>
      <CategoryTiles legend="Zamjenska kategorija" categories={choices} value={id} onChange={(next) => { setId(next); setError(false) }} />
      {error && <p role="alert" className="font-medium">Odaberi zamjensku kategoriju.</p>}
      <DialogActions submit="Premjesti i obriši" onCancel={onCancel} />
    </form>
  )
}
