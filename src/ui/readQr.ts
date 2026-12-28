import { fitInside } from './shrinkImage'

/** Čita QR kod s fotografije. `undefined` ako ga na njoj nema. */
export async function readQr(file: Blob): Promise<string | undefined> {
  const { default: jsQR } = await import('jsqr')
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d', { willReadFrequently: true })!
    // Manja slika briše šum fotografije, a veća čita kod koji je snimljen izdaleka.
    for (const side of [800, 1600]) {
      Object.assign(canvas, fitInside(image.naturalWidth, image.naturalHeight, side, side))
      context.drawImage(image, 0, 0, canvas.width, canvas.height)
      const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height)
      const found = jsQR(data, width, height)
      if (found?.data) return found.data
    }
    return undefined
  } finally {
    URL.revokeObjectURL(url)
  }
}
