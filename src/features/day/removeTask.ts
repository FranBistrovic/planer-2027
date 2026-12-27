import { deleteTask, restoreTask } from '../../data/tasks'
import type { Task } from '../../data/types'
import { saved, showToast } from '../../ui/toast'

/** Briše obavezu bez potvrde i nekoliko sekundi nudi "Poništi". Vraća je li uspjelo. */
export async function removeTask(task: Task) {
  const ok = await saved(deleteTask(task.id))
  if (ok) showToast('Obaveza je obrisana', () => { void saved(restoreTask(task)) })
  return ok
}
