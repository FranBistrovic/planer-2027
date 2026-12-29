import { Icon, type IconName } from './icons'

/** Poziv na prvi unos u praznoj kartici. */
export const EmptyButton = ({ icon, title, text, className = '', onClick }: { icon: IconName; title: string; text: string; className?: string; onClick: () => void }) => (
  <button
    type="button"
    onClick={onClick}
    className={`flex min-h-[76px] w-full items-center gap-3 rounded-group bg-fill py-2 pr-[18px] pl-3.5 text-left shadow-hairline active:bg-active ${className}`}
  >
    <span className="grid size-10 flex-none place-items-center rounded-button bg-accent text-on-accent"><Icon name={icon} /></span>
    <span className="flex-1">
      <span className="block text-[17px] font-semibold">{title}</span>
      <span className="block text-[14px] text-muted">{text}</span>
    </span>
    <Icon name="plus" className="size-[22px] text-accent" />
  </button>
)
