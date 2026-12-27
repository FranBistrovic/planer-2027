import type { ComponentProps } from 'react'

const VARIANTS = {
  quiet: 'bg-fill shadow-hairline active:bg-active',
  primary: 'bg-accent text-on-accent',
  plain: '',
}

interface Props extends ComponentProps<'button'> {
  variant?: keyof typeof VARIANTS
}

export function Button({ variant = 'quiet', className = '', type = 'button', ...props }: Props) {
  return (
    <button
      type={type}
      className={`grid min-h-11 min-w-11 place-items-center rounded-button font-[550] ${VARIANTS[variant]} ${className}`}
      {...props}
    />
  )
}
