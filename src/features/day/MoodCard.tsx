import { useEffect, useState, type ReactNode } from 'react'
import { deleteMood, restoreMood, setMood, setMoodText } from '../../data/moods'
import type { Mood, MoodScore, Shade } from '../../data/types'
import type { DateStr } from '../../domain/dates'
import { saved, showToast } from '../../ui/toast'

/** Razlikuju se izrazom i nazivom, a ne samo nijansom. */
const MOODS: { score: MoodScore; name: string; shade: Shade; lines: string; shapes: ReactNode }[] = [
  { score: 1, name: 'Loše', shade: 6, lines: 'M10.8 14.6l4.2-2M25.2 14.6l-4.2-2M12 26.5Q18 20.5 24 26.5', shapes: <><circle cx="13.5" cy="18" r="1.3" /><circle cx="22.5" cy="18" r="1.3" /></> },
  { score: 2, name: 'Slabo', shade: 5, lines: 'M13 25.3Q18 22.3 23 25.3', shapes: <><circle cx="13" cy="16" r="1.5" /><circle cx="23" cy="16" r="1.5" /></> },
  { score: 3, name: 'Onako', shade: 4, lines: 'M13 24H23', shapes: <><circle cx="13" cy="16" r="1.5" /><circle cx="23" cy="16" r="1.5" /></> },
  { score: 4, name: 'Dobro', shade: 3, lines: 'M12 21.5Q18 27.5 24 21.5', shapes: <><circle cx="13" cy="15.5" r="1.5" /><circle cx="23" cy="15.5" r="1.5" /></> },
  { score: 5, name: 'Odlično', shade: 2, lines: 'M10.5 16.5Q13 12.7 15.5 16.5M20.5 16.5Q23 12.7 25.5 16.5', shapes: <path d="M11 20.5H25Q24.3 28 18 28T11 20.5Z" /> },
]

export function MoodCard({ date, today, mood }: { date: DateStr; today: DateStr; mood: Mood | undefined }) {
  // Izbor se vidi odmah, a ne tek kad ga baza potvrdi.
  const [chosen, setChosen] = useState<MoodScore>()
  useEffect(() => {
    if (chosen === mood?.score) setChosen((current) => (current === chosen ? undefined : current))
  }, [chosen, mood])

  async function choose(score: MoodScore) {
    setChosen(score)
    if (!(await saved(setMood(date, score)))) setChosen(undefined)
  }

  async function remove(removed: Mood) {
    if (await saved(deleteMood(date))) showToast('Raspoloženje je uklonjeno', () => { void saved(restoreMood(removed)) })
  }

  return (
    <section aria-label="Raspoloženje" className="glass-still px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-x-3.5 gap-y-2">
        <h2 id="raspolozenje" className="text-[17px]">{date === today ? 'Kako si danas?' : 'Kako je bilo taj dan?'}</h2>
        <div role="radiogroup" aria-labelledby="raspolozenje" className="flex gap-0.5">
          {MOODS.map(({ score, name, shade, lines, shapes }) => (
            <label
              key={score}
              className="group relative flex min-h-[66px] w-[62px] flex-col items-center justify-center gap-1 rounded-nav text-[13px] font-medium has-checked:bg-active has-checked:font-semibold has-focus-visible:outline-2 has-focus-visible:outline-ring"
            >
              <input
                type="radio"
                name="raspolozenje"
                checked={(chosen ?? mood?.score) === score}
                onChange={() => void choose(score)}
                className="absolute inset-0 size-full cursor-pointer appearance-none rounded-nav outline-none"
              />
              <svg viewBox="0 0 36 36" className="size-9 rounded-full outline-offset-2 outline-accent group-has-checked:outline-2" aria-hidden="true">
                <circle cx="18" cy="18" r="17.5" fill={`var(--n${shade})`} />
                <path d={lines} fill="none" stroke={`var(--g${shade})`} strokeWidth="1.9" strokeLinecap="round" />
                <g fill={`var(--g${shade})`}>{shapes}</g>
              </svg>
              {name}
            </label>
          ))}
        </div>
      </div>
      {mood && (
        <div className="mt-2 flex items-center gap-1.5 border-t border-hair pt-1.5">
          <MoodText date={date} stored={mood.text ?? ''} />
          <button type="button" onClick={() => void remove(mood)} className="min-h-11 rounded-button px-1.5 text-[15px] font-medium active:bg-active">
            Ukloni
          </button>
        </div>
      )}
    </section>
  )
}

/** Svaka se izmjena sprema odmah, pa ni nagli odlazak s ekrana ne gubi tekst. */
function MoodText({ date, stored }: { date: DateStr; stored: string }) {
  const [local, setLocal] = useState<string>()
  useEffect(() => {
    if (local === stored) setLocal((current) => (current === local ? undefined : current))
  }, [local, stored])
  return (
    <input
      data-writing
      aria-label="Rečenica uz raspoloženje"
      placeholder="Dodaj rečenicu (neobavezno)"
      autoComplete="off"
      enterKeyHint="done"
      value={local ?? stored}
      onChange={(e) => {
        setLocal(e.target.value)
        void saved(setMoodText(date, e.target.value))
      }}
      onBlur={() => { if (!local?.trim()) setLocal(undefined) }}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
      className="h-11 min-w-0 flex-1 rounded-icon bg-transparent px-1.5 text-[16px] outline-none placeholder:text-muted placeholder:opacity-100 focus:shadow-focus"
    />
  )
}
