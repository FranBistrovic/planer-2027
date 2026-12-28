import { useState } from 'react'
import { addSeason, updateSeason } from '../../data/cinema'
import type { Season, Watched } from '../../data/types'
import { isSeasonTaken, MAX_SEASON, seasonName, sortSeasons } from '../../domain/cinema'
import { formatFull, type DateStr } from '../../domain/dates'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { DialogActions } from '../../ui/DialogActions'
import { Field, inputClass } from '../../ui/Field'
import { Icon } from '../../ui/icons'
import { saved } from '../../ui/toast'
import { Stars } from '../library/Stars'
import { removeSeason } from './actions'
import { RatingField, ViewingDate } from './fields'

export function Seasons({ item, today }: { item: Watched; today: DateStr }) {
  const [open, setOpen] = useState<Season | 'new'>()
  const close = () => setOpen(undefined)
  return (
    <section aria-labelledby="sezone" className="mt-4">
      <div className="flex min-h-11 items-center justify-between gap-2">
        <h2 id="sezone" className="text-[19px]">Sezone</h2>
        <Button variant="plain" aria-label="Dodaj sezonu" className="grid-flow-col gap-[5px] px-1.5 text-[15px] active:bg-active" onClick={() => setOpen('new')}>
          <Icon name="plus" className="size-[18px] text-accent" />Sezona
        </Button>
      </div>
      <ul className="divide-y divide-hair">
        {sortSeasons(item.seasons ?? []).map((s) => {
          const date = s.watchedDate ? formatFull(s.watchedDate) : 'bez datuma'
          return (
            <li key={s.id}>
              <button
                type="button"
                aria-label={`Uredi: ${seasonName(s)}, ${date}, ${s.rating ? `ocjena ${s.rating} od 5` : 'bez ocjene'}`}
                onClick={() => setOpen(s)}
                className="flex min-h-14 w-full items-center gap-3 py-1.5 text-left active:bg-active"
              >
                <span className="min-w-0 flex-1">
                  <span className="block font-[550]">{seasonName(s)}</span>
                  <span className="block text-[15px] text-muted">{date}</span>
                </span>
                {s.rating ? <Stars rating={s.rating} /> : <span className="text-[15px] text-muted">bez ocjene</span>}
                <Icon name="pen" className="size-[17px] text-accent" />
              </button>
            </li>
          )
        })}
      </ul>
      <Dialog open={!!open} title={open === 'new' ? 'Nova sezona' : 'Uredi sezonu'} onClose={close}>
        {open && <SeasonForm item={item} season={open === 'new' ? undefined : open} today={today} onClose={close} />}
      </Dialog>
    </section>
  )
}

function SeasonForm({ item, season, today, onClose }: { item: Watched; season: Season | undefined; today: DateStr; onClose: () => void }) {
  const seasons = item.seasons ?? []
  const only = !!season && seasons.length === 1
  const [number, setNumber] = useState(String(season ? season.number ?? '' : Math.max(0, ...seasons.map((s) => s.number ?? 0)) + 1))
  const [date, setDate] = useState(season?.watchedDate ?? '')
  const [rating, setRating] = useState(season?.rating)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function save() {
    const fields = { number: Number(number) || undefined, watchedDate: date || undefined, rating }
    if (isSeasonTaken(seasons, fields.number, season?.id)) return setError(fields.number ? `${number}. sezona je već upisana.` : 'Upiši broj sezone.')
    setBusy(true)
    if (await saved(season ? updateSeason(item.id, season.id, fields) : addSeason(item.id, fields))) onClose()
    else setBusy(false)
  }

  return (
    <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); if (!busy) void save() }}>
      <Field label="Broj sezone">
        {(id) => (
          <input
            id={id}
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_SEASON}
            step={1}
            // Serija bez sezona ima samo jednu, bez broja.
            required={!only && !(season && !season.number)}
            autoComplete="off"
            className={inputClass}
            value={number}
            onChange={(e) => { setNumber(e.target.value); setError('') }}
          />
        )}
      </Field>
      <ViewingDate value={date} today={today} onChange={setDate} />
      <RatingField rating={rating} onChange={setRating} />
      {error && <p role="alert" className="font-medium">{error}</p>}
      <DialogActions
        submit="Spremi"
        onCancel={onClose}
        undoable
        onDelete={season && !only ? async () => { if (await removeSeason(item, season)) onClose() } : undefined}
      />
    </form>
  )
}
