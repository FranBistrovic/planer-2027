import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { saved } from './toast'

interface Props {
  labelledBy: string
  placeholder: string
  stored: string
  onSave: (text: string) => Promise<unknown>
}

/** Svaka se izmjena sprema odmah, pa ni nagli odlazak s ekrana ne gubi tekst. */
export function ImpressionArea({ labelledBy, placeholder, stored, onSave }: Props) {
  const [local, setLocal] = useState<string>()
  const text = local ?? stored
  useEffect(() => {
    if (local === stored) setLocal((current) => (current === local ? undefined : current))
  }, [local, stored])

  // Polje raste s tekstom.
  const area = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const e = area.current!
    e.style.height = '0'
    e.style.height = `${Math.max(112, e.scrollHeight)}px`
  }, [text])

  return (
    <textarea
      ref={area}
      aria-labelledby={labelledBy}
      placeholder={placeholder}
      value={text}
      onChange={(e) => {
        setLocal(e.target.value)
        void saved(onSave(e.target.value))
      }}
      onBlur={() => { if (!local?.trim()) setLocal(undefined) }}
      className="block w-full resize-none rounded-[4px] bg-transparent leading-[1.5] placeholder:text-muted placeholder:opacity-100"
    />
  )
}
