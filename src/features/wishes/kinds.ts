import type { Wish } from '../../data/types'
import type { IconName } from '../../ui/icons'

export const KINDS: { kind: Wish['kind']; name: string; one: string; add: string; icon: IconName; hint: string }[] = [
  { kind: 'travel', name: 'Putovanja', one: 'Putovanje', add: 'Dodaj putovanje', icon: 'plane', hint: 'Mjesto koje želiš vidjeti' },
  { kind: 'thing', name: 'Stvari', one: 'Stvar', add: 'Dodaj stvar', icon: 'gift', hint: 'Nešto što želiš imati' },
]
