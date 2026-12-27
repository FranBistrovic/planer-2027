import { useRef, useState } from 'react'
import type { Wish } from '../../data/types'
import { saveWish } from '../../data/wishes'
import type { DateStr } from '../../domain/dates'
import { formatAmount, parseCents } from '../../domain/money'
import { parseUrl } from '../../domain/wishes'
import { Choices } from '../../ui/Choices'
import { Dialog } from '../../ui/Dialog'
import { DialogActions } from '../../ui/DialogActions'
import { Field, inputClass, NOT_BLANK } from '../../ui/Field'
import { ImageButtons, useImageChoice } from '../../ui/imageChoice'
import { openPicker } from '../../ui/openPicker'
import { ShadeChoices } from '../../ui/ShadeChoices'
import { saved, showToast } from '../../ui/toast'
import { KINDS } from './kinds'
import { WishTile } from './WishTile'

/** Postojeća želja ili početni izbor za novu. */
export type WishTarget = Wish | Pick<Wish, 'kind' | 'shade'>

interface Props {
  target: WishTarget | undefined
  /** Adresa spremljene slike. */
  image?: string
  today?: DateStr
  onClose: () => void
}

export function WishDialog({ target, ...props }: Props) {
  return (
    <Dialog open={!!target} title={target && 'id' in target ? 'Uredi želju' : 'Nova želja'} onClose={props.onClose}>
      {target && <WishForm target={target} {...props} />}
    </Dialog>
  )
}

function WishForm({ target, image: stored, today, onClose }: Props & { target: WishTarget }) {
  const wish = 'id' in target ? target : undefined
  const [kind, setKind] = useState(target.kind)
  const [title, setTitle] = useState(wish?.title ?? '')
  const [shade, setShade] = useState(target.shade)
  const [price, setPrice] = useState(wish?.priceCents === undefined ? '' : formatAmount(wish.priceCents))
  const [link, setLink] = useState(wish?.url ?? '')
  const [note, setNote] = useState(wish?.note ?? '')
  const [fulfilled, setFulfilled] = useState(wish?.fulfilledDate)
  const image = useImageChoice(stored, 1200, 1200)
  const [error, setError] = useState<{ field: 'price' | 'link'; text: string }>()
  const [busy, setBusy] = useState(false)
  const priceInput = useRef<HTMLInputElement>(null)
  const linkInput = useRef<HTMLInputElement>(null)

  async function save() {
    const priceCents = price.trim() ? parseCents(price) : undefined
    if (price.trim() && priceCents === undefined) {
      priceInput.current!.focus()
      return setError({ field: 'price', text: 'Upiši cijenu kao broj, s najviše dvije decimale.' })
    }
    const url = link.trim() ? parseUrl(link) : undefined
    if (link.trim() && !url) {
      linkInput.current!.focus()
      return setError({ field: 'link', text: 'Poveznica mora biti web-adresa (http ili https).' })
    }
    setBusy(true)
    const fields = { kind, title: title.trim(), note: note.trim() || undefined, url, priceCents, shade, fulfilledDate: fulfilled }
    if (!(await saved(saveWish(wish?.id, fields, image.image)))) return setBusy(false)
    if (!wish) showToast('Želja je na ploči')
    onClose()
  }

  const message = error?.text || image.error
  return (
    <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); if (!busy && !image.busy) void save() }}>
      <Choices legend="Dio" name="dio" choices={KINDS.map((k) => ({ value: k.kind, content: k.name }))} value={kind} onChange={setKind} />
      <Field label="Naslov">
        {(id) => <input id={id} className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} required pattern={NOT_BLANK} autoComplete="off" />}
      </Field>
      <div className="grid grid-cols-[132px_minmax(0,1fr)] items-start gap-4">
        <div className="wish-preview"><WishTile kind={kind} title={title.trim() || 'Naslov'} shade={shade} image={image.preview} /></div>
        <div className="grid justify-items-start gap-2.5">
          {!image.preview && <div className="max-w-[190px]"><ShadeChoices legend="Nijansa pločice" value={shade} onChange={setShade} /></div>}
          <ImageButtons label="Slika želje" choice={image} />
        </div>
      </div>
      <div className="grid grid-cols-2 items-end gap-2.5">
        <Field label="Cijena u € (neobavezno)">
          {(id) => (
            <input
              ref={priceInput}
              id={id}
              inputMode="decimal"
              autoComplete="off"
              aria-invalid={error?.field === 'price'}
              className={inputClass}
              value={price}
              onChange={(e) => { setPrice(e.target.value); setError(undefined) }}
            />
          )}
        </Field>
        <Field label="Poveznica (neobavezno)">
          {(id) => (
            <input
              ref={linkInput}
              id={id}
              inputMode="url"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              autoComplete="off"
              aria-invalid={error?.field === 'link'}
              className={inputClass}
              value={link}
              onChange={(e) => { setLink(e.target.value); setError(undefined) }}
            />
          )}
        </Field>
      </div>
      <Field label="Bilješka (neobavezno)">
        {(id) => <textarea id={id} rows={3} className={`${inputClass} resize-none`} value={note} onChange={(e) => setNote(e.target.value)} />}
      </Field>
      {wish?.fulfilledDate && (
        <Field label="Ostvareno">
          {(id) => <input id={id} type="date" required max={today} className={inputClass} value={fulfilled} onClick={openPicker} onChange={(e) => setFulfilled(e.target.value)} />}
        </Field>
      )}
      {message && <p role="alert" className="font-medium">{message}</p>}
      <DialogActions submit="Spremi" onCancel={onClose} />
    </form>
  )
}
