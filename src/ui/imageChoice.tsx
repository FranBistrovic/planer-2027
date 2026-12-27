import { useEffect, useRef, useState } from 'react'
import type { StoredImage } from '../data/types'
import { Button } from './Button'
import { Icon } from './icons'
import { imageUrl } from './imageUrl'
import { shrinkImage } from './shrinkImage'

/** Odabir slike u obrascu. `stored` je adresa već spremljene slike. */
export function useImageChoice(stored: string | undefined, maxWidth: number, maxHeight: number) {
  /** `undefined` dok se slika ne promijeni, `null` kad se ukloni. */
  const [image, setImage] = useState<StoredImage | null>()
  const [preview, setPreview] = useState(stored)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!image) return setPreview(image === null ? undefined : stored)
    const url = imageUrl(image)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [image, stored])

  async function choose(file: File) {
    setBusy(true)
    setError('')
    try {
      setImage(await shrinkImage(file, maxWidth, maxHeight))
    } catch (e) {
      console.warn(e)
      setError('Ta se slika ne može otvoriti. Odaberi drugu.')
    } finally {
      setBusy(false)
    }
  }

  return { image, preview, error, busy, choose, remove: () => { setImage(null); setError('') } }
}

export function ImageButtons({ label, choice: { preview, choose, remove } }: { label: string; choice: ReturnType<typeof useImageChoice> }) {
  const picker = useRef<HTMLInputElement>(null)
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Button className="grid-flow-col gap-[7px] px-3.5 text-[15px]" onClick={() => picker.current!.click()}>
          <Icon name="photo" className="size-[18px] text-accent" />{preview ? 'Druga slika' : 'Odaberi sliku'}
        </Button>
        {preview && <Button className="px-3.5 text-[15px]" onClick={remove}>Ukloni sliku</Button>}
      </div>
      <input
        ref={picker}
        type="file"
        accept="image/*"
        aria-label={label}
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0]
          // Ista slika mora se moći odabrati i drugi put.
          e.target.value = ''
          if (file) void choose(file)
        }}
      />
    </>
  )
}
