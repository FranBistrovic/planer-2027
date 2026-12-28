import { useRef, useState } from 'react'
import { countItems, deleteCategory, isPermanent, useCategories } from '../../data/categories'
import type { Category } from '../../data/types'
import { Button } from '../../ui/Button'
import { CategoryIcon } from '../../ui/CategoryIcon'
import { Dialog } from '../../ui/Dialog'
import { Icon } from '../../ui/icons'
import { ReplaceCategory } from '../../ui/ReplaceCategory'
import { clearUndo, saved, showToast } from '../../ui/toast'
import { CategoryForm } from '../day/CategoryDialog'

type Step =
  | { name: 'new' }
  | { name: 'edit'; category: Category }
  | { name: 'replace'; category: Category; items: number }

const titleOf = (step: Step | undefined) =>
  step?.name === 'replace' ? `Obriši kategoriju „${step.category.name}“` : step?.name === 'edit' ? 'Uredi kategoriju' : 'Nova kategorija'

export function CategorySettings() {
  const categories = useCategories()
  const [step, setStep] = useState<Step>()
  // Dvostruki dodir ne smije brisati dvaput.
  const deleting = useRef(false)
  const close = () => setStep(undefined)
  if (!categories) return null

  async function remove(category: Category, replacementId?: string) {
    if (deleting.current) return
    deleting.current = true
    const work = deleteCategory(category.id, replacementId)
    const done = await saved(work)
    deleting.current = false
    if (!done) return
    const undo = await work
    // Ranije "Poništi" moglo bi vratiti stavku u kategoriju koje više nema.
    clearUndo()
    showToast(`Kategorija „${category.name}“ je obrisana`, () => { void saved(undo()) })
    close()
  }

  return (
    <section aria-labelledby="postavke-kategorije" className="rounded-group bg-fill p-4 shadow-hairline">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div>
          <h2 id="postavke-kategorije" className="text-[17px]">Kategorije</h2>
          <p className="mt-0.5 text-[15px] text-muted">Zajedničke su obavezama i događajima.</p>
        </div>
        <Button className="grid-flow-col gap-[7px] pr-3.5 pl-[11px]" onClick={() => setStep({ name: 'new' })}>
          <Icon name="plus" className="size-[18px] text-accent" />Nova kategorija
        </Button>
      </div>
      <ul className="one-col mt-2 grid grid-cols-2 gap-x-6">
        {categories.map((category) => (
          <li key={category.id}>
            <button
              type="button"
              aria-label={`Uredi kategoriju: ${category.name}`}
              className="flex min-h-[50px] w-full items-center gap-[11px] rounded-button text-left font-medium active:bg-active"
              onClick={() => setStep({ name: 'edit', category })}
            >
              <CategoryIcon icon={category.icon} shade={category.shade} />
              <span className="min-w-0 flex-1 wrap-anywhere">{category.name}</span>
              <Icon name="pen" className="size-[18px] text-accent" />
            </button>
          </li>
        ))}
      </ul>

      <Dialog open={!!step} title={titleOf(step)} onClose={close}>
        {step?.name === 'new' && <CategoryForm onClose={close} />}
        {step?.name === 'edit' && (
          <CategoryForm
            category={step.category}
            onClose={close}
            onDelete={isPermanent(step.category) ? undefined : async () => {
              const items = await countItems(step.category.id)
              if (items) setStep({ name: 'replace', category: step.category, items })
              else await remove(step.category)
            }}
          />
        )}
        {step?.name === 'replace' && (
          <ReplaceCategory
            choices={categories.filter((c) => c.id !== step.category.id)}
            onCancel={() => setStep({ name: 'edit', category: step.category })}
            onSubmit={(id) => remove(step.category, id)}
          >
            Broj obaveza i događaja: {step.items}.
          </ReplaceCategory>
        )}
      </Dialog>
    </section>
  )
}
