import { deleteSeason, deleteWatched } from '../../data/cinema'
import type { Season, Watched } from '../../data/types'
import { seasonName } from '../../domain/cinema'
import { withUndo } from '../../ui/toast'

export const removeWatched = (item: Watched) => withUndo(deleteWatched(item.id), (undo) => undo, () => `Obrisano: ${item.title}`)

export const removeSeason = (item: Watched, season: Season) =>
  withUndo(deleteSeason(item.id, season.id), (undo) => undo, () => `Obrisano: ${seasonName(season)}`)
