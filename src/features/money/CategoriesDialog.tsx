import { useState } from 'react'
import { addMoneyCategory, countEntries, deleteMoneyCategory, updateMoneyCategory } from '../../data/money'
import type { MoneyCategory, MoneyKind } from '../../data/types'
import { Button } from '../../ui/Button'
import { CategoryIcon } from '../../ui/CategoryIcon'
import { Choices } from '../../ui/Choices'
import { Dialog } from '../../ui/Dialog'
import { DialogActions } from '../../ui/DialogActions'
import { Field, inputClass, NOT_BLANK } from '../../ui/Field'
import { categoryIconName, Icon, MONEY_ICONS } from '../../ui/icons'
import { nextShade, ShadeChoices } from '../../ui/ShadeChoices'
import { saved, withUndo } from '../../ui/toast'
import { CategoryTiles } from './CategoryTiles'
import { kindNames, KINDS } from './kinds'

type Step =
  | { name: 'list' }
  | { name: 'edit'; kind: MoneyKind; category?: MoneyCategory }
  | { name: 'replace'; category: MoneyCategory; entries: number }

interface Props {
  open: boolean
  categories: MoneyCategory[]
  onClose: () => void
}

const LIST: Step = { name: 'list' }

/** Popis, uređivanje i brisanje kategorija novca, u istom dijalogu. */
export function CategoriesDialog({ open, categories, onClose }: Props) {
  const [step, setStep] = useState<Step>(LIST)
  const close = () => { setStep(LIST); onClose() }
  const title = step.name === 'list' ? 'Kategorije novca'
    : step.name === 'replace' ? `Obriši kategoriju „${step.category.name}“`
      : step.category ? 'Uredi kategoriju' : `Nova kategorija: ${kindNames(step.kind).many.toLowerCase()}`

  // Nakon brisanja dijalog se zatvara, da se "Poništi" može dodirnuti.
  const remove = async (category: MoneyCategory, replacementId?: string) => {
    const done = await withUndo(deleteMoneyCategory(category.id, replacementId), (undo) => undo, () => `Kategorija „${category.name}“ je obrisana`)
    if (done) close()
  }

  return (
    <Dialog open={open} title={title} onClose={close}>
      {step.name === 'list' && <CategoryList categories={categories} onStep={setStep} onClose={close} />}
      {step.name === 'edit' && (
        <CategoryForm
          {...step}
          siblings={categories.filter((c) => c.kind === step.kind).length}
          onDone={() => setStep(LIST)}
          onDelete={async (category) => {
            const entries = await countEntries(category.id)
            if (entries) setStep({ name: 'replace', category, entries })
            else await remove(category)
          }}
        />
      )}
      {step.name === 'replace' && (
        <ReplaceForm
          entries={step.entries}
          choices={categories.filter((c) => c.kind === step.category.kind && c.id !== step.category.id)}
          onCancel={() => setStep({ name: 'edit', kind: step.category.kind, category: step.category })}
          onSubmit={(id) => remove(step.category, id)}
        />
      )}
    </Dialog>
  )
}

function CategoryList({ categories, onStep, onClose }: { categories: MoneyCategory[]; onStep: (step: Step) => void; onClose: () => void }) {
  return (
    <div className="grid gap-3.5">
      {KINDS.map(({ kind, many }) => (
        <section key={kind} aria-label={many}>
          <div className="flex items-center justify-between">
            <h3 className="text-[17px]">{many}</h3>
            <Button
              variant="plain"
              aria-label={`Nova kategorija, ${many.toLowerCase()}`}
              className="grid-flow-col gap-[5px] px-1.5 text-[15px] active:bg-active"
              onClick={() => onStep({ name: 'edit', kind })}
            >
              <Icon name="plus" className="size-[18px] text-accent" />Nova
            </Button>
          </div>
          <ul className="divide-y divide-hair">
            {categories.filter((c) => c.kind === kind).map((category) => (
              <li key={category.id}>
                <button
                  type="button"
                  aria-label={`Uredi kategoriju: ${category.name}`}
                  className="flex min-h-[50px] w-full items-center gap-[11px] rounded-button text-left font-medium active:bg-active"
                  onClick={() => onStep({ name: 'edit', kind, category })}
                >
                  <CategoryIcon icon={category.icon} shade={category.shade} />
                  <span className="min-w-0 flex-1 wrap-anywhere">{category.name}</span>
                  <Icon name="pen" className="size-[18px] text-accent" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <Button variant="primary" className="justify-self-end px-[18px]" onClick={onClose}>Gotovo</Button>
    </div>
  )
}

interface FormProps {
  kind: MoneyKind
  category?: MoneyCategory
  /** Broj kategorija iste vrste. */
  siblings: number
  onDone: () => void
  onDelete: (category: MoneyCategory) => Promise<void>
}

function CategoryForm({ kind, category, siblings, onDone, onDelete }: FormProps) {
  const [name, setName] = useState(category?.name ?? '')
  const [shade, setShade] = useState(category?.shade ?? nextShade(siblings))
  const [icon, setIcon] = useState(categoryIconName(category?.icon ?? 'dots'))
  const [busy, setBusy] = useState(false)
  const last = !!category && siblings < 2

  async function save() {
    setBusy(true)
    const fields = { name: name.trim(), shade, icon }
    if (await saved(category ? updateMoneyCategory(category.id, fields) : addMoneyCategory(kind, fields))) onDone()
    else setBusy(false)
  }

  return (
    <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); if (!busy) void save() }}>
      <Field label="Naziv">
        {(id) => <input id={id} className={inputClass} value={name} onChange={(e) => setName(e.target.value)} required pattern={NOT_BLANK} maxLength={24} autoComplete="off" />}
      </Field>
      <ShadeChoices legend="Nijansa" value={shade} onChange={setShade} />
      <Choices
        legend="Ikona"
        name="ikona"
        value={icon}
        onChange={setIcon}
        choices={MONEY_ICONS.map(([key, label]) => ({ value: key, label, content: <Icon name={key} /> }))}
      />
      {last && <p className="text-[14px] text-muted">Zadnja kategorija u dijelu {kindNames(kind).many} ne može se obrisati.</p>}
      <DialogActions submit={category ? 'Spremi' : 'Stvori'} onCancel={onDone} undoable onDelete={category && !last ? () => void onDelete(category) : undefined} />
    </form>
  )
}

interface ReplaceProps {
  entries: number
  choices: MoneyCategory[]
  onCancel: () => void
  onSubmit: (id: string) => Promise<void>
}

function ReplaceForm({ entries, choices, onCancel, onSubmit }: ReplaceProps) {
  const [id, setId] = useState<string>()
  const [error, setError] = useState(false)
  return (
    <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); if (id) void onSubmit(id); else setError(true) }}>
      <p>Broj unosa: {entries}. Ostaju sačuvani i prelaze u kategoriju koju odabereš.</p>
      <CategoryTiles legend="Zamjenska kategorija" categories={choices} value={id} onChange={(next) => { setId(next); setError(false) }} />
      {error && <p role="alert" className="font-medium">Odaberi zamjensku kategoriju.</p>}
      <DialogActions submit="Premjesti i obriši" onCancel={onCancel} />
    </form>
  )
}
