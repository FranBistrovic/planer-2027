import { useState } from 'react'
import { deleteDeal, saveDeal, setDealDone } from '../../data/deals'
import type { Deal } from '../../data/types'
import { formatShort, type DateStr } from '../../domain/dates'
import { DEAL_KINDS, dealLook, doneDeals, dueText, openDeals, suggestedPeople } from '../../domain/deals'
import { Button } from '../../ui/Button'
import { Choices } from '../../ui/Choices'
import { Dialog } from '../../ui/Dialog'
import { DialogActions } from '../../ui/DialogActions'
import { EmptyButton } from '../../ui/EmptyButton'
import { Field, inputClass, NOT_BLANK } from '../../ui/Field'
import { Fold } from '../../ui/Fold'
import { GlassCard } from '../../ui/GlassCard'
import { Icon } from '../../ui/icons'
import { OptionalField } from '../../ui/OptionalField'
import { withUndo } from '../../ui/toast'

interface Props {
  deals: Deal[]
  today: DateStr
  onAdd: () => void
  onOpen: (deal: Deal) => void
}

/** Obećanja i zajednički planovi kao ceduljice. */
export function Deals({ deals, today, onAdd, onOpen }: Props) {
  const open = openDeals(deals)
  const done = doneDeals(deals)
  return (
    <GlassCard aria-labelledby="dogovori" className="p-4">
      <h2 id="dogovori" className="mb-3 px-1 text-[23px]">Dogovori</h2>
      {open.length ? <ul className="deals">{open.map((deal) => <DealCard key={deal.id} deal={deal} today={today} onOpen={() => onOpen(deal)} />)}</ul> : (
        <EmptyButton
          icon="pen"
          title={done.length ? 'Svi su dogovori ispunjeni' : 'Obećanje ili zajednički plan'}
          text={done.length ? 'Dodaj novi dogovor' : 'Dodaj prvi dogovor'}
          onClick={onAdd}
        />
      )}
      {done.length > 0 && (
        <div className="mt-3 border-t border-hair pt-1.5">
          <Fold title="Ispunjeno" count={done.length}>
            <ul className="divide-y divide-hair">
              {done.map((deal) => (
                <li key={deal.id} className="flex items-center gap-1">
                  <button type="button" onClick={() => onOpen(deal)} className="min-h-[54px] min-w-0 flex-1 rounded-button px-1.5 py-1.5 text-left leading-tight active:bg-active">
                    <span className="block font-[550] wrap-anywhere">{deal.title}</span>
                    <span className="block text-[14px] text-muted">{[dealLook(deal.kind).name, deal.person, `ispunjeno ${formatShort(deal.doneDate!, today)}`].filter(Boolean).join(' · ')}</span>
                  </button>
                  <Button
                    variant="plain" aria-label={`Vrati u dogovore: ${deal.title}`} className="grid-flow-col gap-1.5 px-2 text-[15px] active:bg-active"
                    onClick={() => void withUndo(setDealDone(deal.id, undefined), (undo) => undo, () => 'Dogovor je vraćen')}
                  >
                    <Icon name="undo" className="size-[18px] text-accent" />Vrati
                  </Button>
                </li>
              ))}
            </ul>
          </Fold>
        </div>
      )}
    </GlassCard>
  )
}

function DealCard({ deal: { id, kind, title, person, dueDate, note }, today, onOpen }: { deal: Deal; today: DateStr; onOpen: () => void }) {
  const { name, shade, icon } = dealLook(kind)
  const due = dueDate && dueText(dueDate, today)
  return (
    <li className="deal-card" style={{ background: `var(--n${shade})`, color: `var(--g${shade})` }}>
      <button type="button" aria-label={[`Uredi dogovor: ${title}`, name, person, due].filter(Boolean).join(', ')} onClick={onOpen}>
        <span className="flex items-center gap-1.5 text-[13.5px] font-medium whitespace-nowrap"><Icon name={icon} className="size-4" />{name}</span>
        <span className="deal-title">{title}</span>
        {(person || due) && <span className="mt-1.5 block text-[14.5px] leading-snug font-[550] wrap-anywhere">{[person, due].filter(Boolean).join(' · ')}</span>}
        {note && <span className="deal-text">{note}</span>}
      </button>
      <button
        type="button" aria-label={`Ispunjeno: ${title}`} className="flex min-h-11 items-center gap-1.5 px-3.5 pb-1 text-[15px] font-semibold"
        onClick={() => void withUndo(setDealDone(id, today), (undo) => undo, () => 'Dogovor je ispunjen')}
      >
        <Icon name="check" className="size-[18px]" />Ispunjeno
      </button>
    </li>
  )
}

/** Postojeći dogovor ili novi. */
export type DealTarget = Deal | 'new'

export function DealDialog({ target, deals, onClose }: { target: DealTarget | undefined; deals: Deal[]; onClose: () => void }) {
  return (
    <Dialog open={!!target} title={target === 'new' ? 'Novi dogovor' : 'Uredi dogovor'} onClose={onClose}>
      {target && <DealForm deal={target === 'new' ? undefined : target} deals={deals} onClose={onClose} />}
    </Dialog>
  )
}

function DealForm({ deal, deals, onClose }: { deal?: Deal; deals: Deal[]; onClose: () => void }) {
  const [title, setTitle] = useState(deal?.title ?? '')
  const [kind, setKind] = useState(deal?.kind)
  const [person, setPerson] = useState(deal?.person ?? '')
  const [dueDate, setDueDate] = useState(deal?.dueDate ?? '')
  const [note, setNote] = useState(deal?.note ?? '')
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(false)
  const people = suggestedPeople(deals, person)

  async function save() {
    if (!kind) return setError(true)
    setBusy(true)
    const work = saveDeal(deal?.id, { kind, title: title.trim(), person: person.trim(), dueDate: dueDate || undefined, note: note.trim() })
    if (await withUndo(work, (undo) => undo, () => (deal ? 'Promjena je spremljena' : 'Dogovor je dodan'))) onClose()
    else setBusy(false)
  }

  async function remove() {
    if (await withUndo(deleteDeal(deal!.id), (undo) => undo, () => 'Dogovor je obrisan')) onClose()
  }

  return (
    <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); if (!busy) void save() }}>
      <Field label="Što je dogovoreno">
        {(id) => <input id={id} data-autofocus={deal ? undefined : true} className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} required pattern={NOT_BLANK} autoComplete="off" />}
      </Field>
      <Choices legend="Vrsta" name="vrsta" choices={DEAL_KINDS.map((k) => ({ value: k.kind, content: k.name }))} value={kind} onChange={(k) => { setKind(k); setError(false) }} />
      <div>
        <Field label="S kim (neobavezno)">
          {(id) => <input id={id} className={inputClass} value={person} onChange={(e) => setPerson(e.target.value)} autoComplete="off" autoCapitalize="words" />}
        </Field>
        {people.length > 0 && (
          <div role="group" aria-label="Ranija imena" className="mt-2 flex flex-wrap gap-[7px]">
            {people.map((name) => <Button key={name} className="px-3 !font-[450]" onClick={() => setPerson(name)}>{name}</Button>)}
          </div>
        )}
      </div>
      <OptionalField label="Rok (neobavezno)" clearLabel="Ukloni rok" type="date" value={dueDate} onChange={setDueDate} />
      <Field label="Bilješka (neobavezno)">
        {(id) => <textarea id={id} rows={2} className={`${inputClass} resize-none`} value={note} onChange={(e) => setNote(e.target.value)} />}
      </Field>
      {error && <p role="alert" className="font-medium">Odaberi vrstu dogovora.</p>}
      <DialogActions submit="Spremi" onCancel={onClose} undoable onDelete={deal && (() => void remove())} />
    </form>
  )
}
