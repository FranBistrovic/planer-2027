import type { StoredImage, Timestamp } from '../data/types'

export const imageUrl = ({ data, mime }: StoredImage) => URL.createObjectURL(new Blob([data], { type: mime }))

const urls = new Map<string, { updatedAt: Timestamp; url: string }>()

/** Adresa spremljene slike. Ista slika uvijek dobiva istu, pa se pri povratku na ekran ne učitava ponovno. */
export function storedUrl(id: string, image: (StoredImage & { updatedAt: Timestamp }) | undefined): string | undefined {
  if (!image) return undefined
  const known = urls.get(id)
  if (known?.updatedAt === image.updatedAt) return known.url
  if (known) URL.revokeObjectURL(known.url)
  const url = imageUrl(image)
  urls.set(id, { updatedAt: image.updatedAt, url })
  return url
}
