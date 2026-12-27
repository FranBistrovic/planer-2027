import { addPages, deleteBook, finishBook, type PagesResult, type Undo } from '../../data/books'
import type { Book } from '../../data/types'
import { pagesCount } from '../../domain/books'
import type { DateStr } from '../../domain/dates'
import { saved, showToast } from '../../ui/toast'

const onShelf = (title: string) => `„${title}“ je na polici`

/** Sprema promjenu i nudi "Poništi". Vraća je li uspjelo. */
async function withUndo<T>(work: Promise<T>, undoOf: (result: T) => Undo, message: (result: T) => string): Promise<boolean> {
  if (!(await saved(work))) return false
  const result = await work
  showToast(message(result), () => { void saved(undoOf(result)()) })
  return true
}

export const changedPages = (book: Book, work: Promise<PagesResult>, message: string) =>
  withUndo(work, (r) => r.undo, ({ moved }) =>
    moved === 'read' ? `Pročitano! ${onShelf(book.title)}` : moved === 'reading' ? 'Knjiga je opet u „Čitam“' : message)

export const addReadPages = (book: Book, pages: number, today: DateStr) =>
  changedPages(book, addPages(book.id, pages, today), `Dodano: ${pagesCount(pages)}`)

export const finish = (book: Book, today: DateStr) => withUndo(finishBook(book.id, today), (undo) => undo, () => onShelf(book.title))

export const removeBook = (book: Book) => withUndo(deleteBook(book.id), (undo) => undo, () => 'Knjiga je obrisana')
