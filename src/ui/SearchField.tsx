import { Icon } from './icons'

interface Props {
  label: string
  placeholder: string
  value: string
  onChange: (value: string) => void
  className?: string
}

export function SearchField({ label, placeholder, value, onChange, className = '' }: Props) {
  return (
    <div role="search" className={`flex items-center rounded-nav bg-fill pl-[13px] shadow-hairline focus-within:shadow-focus ${className}`}>
      <Icon name="search" className="size-[22px] flex-none text-muted" />
      <input
        type="search"
        aria-label={label}
        placeholder={placeholder}
        autoComplete="off"
        enterKeyHint="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
        className="h-[46px] min-w-0 flex-1 appearance-none bg-transparent px-2.5 text-[16px] outline-none placeholder:text-muted placeholder:opacity-100 [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button type="button" aria-label="Očisti pretragu" className="grid size-11 flex-none place-items-center rounded-button" onClick={() => onChange('')}>
          <Icon name="close" />
        </button>
      )}
    </div>
  )
}
