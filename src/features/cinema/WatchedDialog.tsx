import { useState } from 'react'
import { addSeason, saveWatched } from '../../data/cinema'
import type { Shade, Watched } from '../../data/types'
import { isSeasonTaken, latest, MAX_SEASON, sameText } from '../../domain/cinema'
import type { DateStr } from '../../domain/dates'
import { Choices } from '../../ui/Choices'
import { Dialog } from '../../ui/Dialog'
import { DialogActions } from '../../ui/DialogActions'
import { Field, inputClass, NOT_BLANK } from '../../ui/Field'
import { ImageButtons, useImageChoice } from '../../ui/imageChoice'
import { ShadeChoices } from '../../ui/ShadeChoices'
import { saved, showToast } from '../../ui/toast'
import { CompanyField, PlaceField, RatingField, useCompany, ViewingDate } from './fields'
import { PosterCover } from './PosterCover'

const KINDS = [{ value: 'film', content: 'Film' }, { value: 'series', content: 'Serija' }] satisfies { value: Watched['kind']; content: string }[]

/** Postojeći zapis ili nijansa za novi. */
export type WatchedTarget = Watched | { shade: Shade }

interface Props {
  target: WatchedTarget | undefined
  all: Watched[]
  /** Spremljena slika plakata. */
  image?: string
  today: DateStr
  onClose: () => void
}

export function WatchedDialog({ target, ...props }: Props) {
  return (
    <Dialog open={!!target} title={target && 'id' in target ? 'Uredi gledanje' : 'Novo gledanje'} onClose={props.onClose}>
      {target && <WatchedForm target={target} {...props} />}
    </Dialog>
  )
}

function WatchedForm({ target, all, image, today, onClose }: Props & { target: WatchedTarget }) {
  const item = 'id' in target ? target : undefined
  const shown = item && latest(item)
  const [kind, setKind] = useState<Watched['kind']>(item?.kind ?? 'film')
  const [title, setTitle] = useState(item?.title ?? '')
  const [season, setSeason] = useState('')
  const [date, setDate] = useState(shown?.watchedDate ?? '')
  const [rating, setRating] = useState(shown?.rating)
  const [place, setPlace] = useState(item?.place)
  const company = useCompany(item, all)
  const [impression, setImpression] = useState('')
  const [shade, setShade] = useState(target.shade)
  const poster = useImageChoice(image, 600, 900)
  const [busy, setBusy] = useState(false)

  const number = Number(season) || undefined
  /** Serija koja je već u zbirci: sezona se dodaje njoj, umjesto drugog plakata. */
  const existing = !item && kind === 'series' ? all.find((w) => w.kind === 'series' && sameText(w.title, title)) : undefined
  const blocked = existing && (!number || isSeasonTaken(existing.seasons!, number))
  // Datum i ocjena postojeće serije pripadaju sezonama i mijenjaju se ondje.
  const inSeasons = item?.kind === 'series' && kind === 'series'

  async function save() {
    if (blocked) return
    setBusy(true)
    const viewing = { number: kind === 'series' ? number : undefined, watchedDate: date || undefined, rating }
    const work = existing ? addSeason(existing.id, viewing) : saveWatched(item?.id, {
      kind,
      title: title.trim(),
      place,
      alone: company.company.alone || undefined,
      companions: company.names,
      shade,
      viewing,
      ...(!item && { impression: impression.trim() || undefined }),
    }, poster.image)
    if (!(await saved(work))) return setBusy(false)
    if (!item) showToast(existing ? `Sezona je dodana u „${existing.title}“` : 'Dodano u zbirku')
    onClose()
  }

  return (
    <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); if (!busy && !poster.busy) void save() }}>
      {/* Više sezona ne stane u film. */}
      {!(item?.seasons && item.seasons.length > 1) && <Choices legend="Vrsta" name="vrsta" even choices={KINDS} value={kind} onChange={setKind} />}
      <div className={kind === 'series' && !inSeasons ? 'grid grid-cols-[minmax(0,1fr)_96px] gap-2.5' : ''}>
        <Field label="Naslov">
          {(id) => <input id={id} className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} required pattern={NOT_BLANK} autoComplete="off" />}
        </Field>
        {kind === 'series' && !inSeasons && (
          <Field label="Sezona">
            {(id) => (
              <input id={id} type="number" inputMode="numeric" min={1} max={MAX_SEASON} step={1} autoComplete="off" className={inputClass} value={season} onChange={(e) => setSeason(e.target.value)} />
            )}
          </Field>
        )}
      </div>
      {existing && (
        <p role="status" className="rounded-button bg-active px-3.5 py-2.5 text-[15px] wrap-anywhere">
          „{existing.title}“ je već u zbirci. {!number ? 'Upiši broj nove sezone.' : blocked ? `${number}. sezona je već upisana.` : `Ondje se dodaje ${number}. sezona.`}
        </p>
      )}
      <p className="-mb-1 border-t border-hair pt-3 text-[15px] text-muted">{inSeasons ? 'Datum i ocjena mijenjaju se u popisu sezona.' : 'Sve ostalo je neobavezno.'}</p>
      {!inSeasons && <ViewingDate value={date} today={today} onChange={setDate} />}
      {!existing && <PlaceField value={place} onChange={setPlace} />}
      {!existing && <CompanyField {...company} />}
      {!inSeasons && <RatingField rating={rating} onChange={setRating} />}
      {!item && !existing && (
        <Field label="Kratak dojam">
          {(id) => <textarea id={id} rows={2} className={`${inputClass} resize-none`} value={impression} onChange={(e) => setImpression(e.target.value)} />}
        </Field>
      )}
      {!existing && (
        <div className="grid grid-cols-[104px_minmax(0,1fr)] items-start gap-4">
          <PosterCover title={title.trim() || 'Naslov'} kind={kind} season={inSeasons ? shown?.season : number} shade={shade} image={poster.preview} />
          <div className="grid justify-items-start gap-2.5">
            {!poster.preview && <div className="max-w-[190px]"><ShadeChoices legend="Nijansa plakata" value={shade} onChange={setShade} /></div>}
            <ImageButtons label="Slika plakata" choice={poster} />
          </div>
        </div>
      )}
      {poster.error && <p role="alert" className="font-medium">{poster.error}</p>}
      {/* Uvijek vidljivo: za brz unos dovoljan je naslov, a obrazac je dug. */}
      <div className="dialog-foot sticky -bottom-[22px] -mx-[22px] -mb-[22px] border-t border-hair bg-solid px-[22px] pt-2 pb-3.5">
        <DialogActions submit={existing ? 'Dodaj sezonu' : 'Spremi'} onCancel={onClose} />
      </div>
    </form>
  )
}
