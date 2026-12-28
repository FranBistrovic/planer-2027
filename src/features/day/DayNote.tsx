import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { flushNotes, pendingNote, saveNote } from '../../data/notes'
import type { DateStr } from '../../domain/dates'

export function DayNote({ date, saved }: { date: DateStr; saved: string }) {
  // Tekst koji još nije stigao u bazu ima prednost pred spremljenim.
  const [local, setLocal] = useState(() => pendingNote(date))
  const text = local ?? saved
  useEffect(() => {
    // Noviji tekst, upisan u međuvremenu, mora ostati.
    if (local === saved) setLocal((current) => (current === local ? undefined : current))
  }, [local, saved])

  // Polje raste s tekstom.
  const area = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const e = area.current!
    e.style.minHeight = '0'
    e.style.height = '0'
    const { scrollHeight } = e
    e.style.height = ''
    e.style.minHeight = `${Math.max(58, scrollHeight)}px`
  }, [text])

  return (
    <section className="note-card glass-still">
      <h2 className="text-[17px]"><label htmlFor="biljeska">Bilješka</label></h2>
      <textarea
        ref={area}
        id="biljeska"
        value={text}
        placeholder="Zapiši misao ili nešto važno za ovaj dan"
        onChange={(e) => {
          setLocal(e.target.value)
          saveNote(date, e.target.value)
        }}
        onBlur={() => { flushNotes().catch(console.error) }}
        className="block w-full resize-none rounded-[4px] bg-transparent pt-1 leading-[1.45] placeholder:text-muted placeholder:opacity-100"
      />
    </section>
  )
}
