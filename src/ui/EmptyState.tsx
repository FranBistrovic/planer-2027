import { Icon, type IconName } from './icons'

export function EmptyState({ icon, title, text }: { icon: IconName; title: string; text: string }) {
  return (
    <div className="m-auto grid max-w-[340px] justify-items-center gap-1.5 px-4 py-10 text-center">
      <span className="mb-2 grid size-14 place-items-center rounded-group bg-fill text-accent shadow-hairline">
        <Icon name={icon} className="size-7" />
      </span>
      <h2 className="text-[19px]">{title}</h2>
      <p className="text-[15px] text-muted">{text}</p>
    </div>
  )
}
