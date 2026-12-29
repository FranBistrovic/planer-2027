import { Link } from 'react-router'
import type { Shade } from '../../data/types'
import { CategoryIcon } from '../../ui/CategoryIcon'
import { Icon } from '../../ui/icons'
import { groupCard } from './CategoryGroup'

interface Props {
  to: string
  icon: string
  shade: Shade
  title: string
  detail: string
}

/** Dogovor ili dug kojem je rok prikazani dan; otvara zapis iz kojeg se čita. */
export const DueCard = ({ to, icon, shade, title, detail }: Props) => (
  <Link to={to} className={`${groupCard} flex min-h-[60px] items-center gap-2.5 px-3.5 py-2 active:bg-active`}>
    <CategoryIcon icon={icon} shade={shade} />
    <span className="min-w-0 flex-1 leading-tight wrap-anywhere">
      <span className="block text-[17px] font-semibold">{title}</span>{' '}
      <span className="block text-[14px] text-muted">{detail}</span>
    </span>
    <Icon name="right" className="size-[18px] text-accent" />
  </Link>
)
