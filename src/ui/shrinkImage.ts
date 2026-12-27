/** Mjere koje stanu u zadani okvir uz isti omjer; manja slika se ne povećava. */
export function fitInside(width: number, height: number, maxWidth: number, maxHeight: number) {
  const scale = Math.min(1, maxWidth / width, maxHeight / height)
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

/** Smanjuje odabranu sliku i pretvara je u JPEG. Baca grešku ako se ne može otvoriti. */
export async function shrinkImage(file: Blob, maxWidth: number, maxHeight: number): Promise<{ data: ArrayBuffer; mime: string }> {
  const url = URL.createObjectURL(file)
  try {
    // Element <img> poštuje zakrenutost fotografije zapisanu u datoteci.
    const image = new Image()
    image.src = url
    await image.decode()
    const canvas = document.createElement('canvas')
    Object.assign(canvas, fitInside(image.naturalWidth, image.naturalHeight, maxWidth, maxHeight))
    const context = canvas.getContext('2d')!
    // JPEG nema prozirnosti, a bez podloge bi prozirni dijelovi postali crni.
    context.fillStyle = 'white'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>((resolve) => { canvas.toBlob(resolve, 'image/jpeg', 0.82) })
    if (!blob) throw new Error('Slika se ne može spremiti')
    return { data: await blob.arrayBuffer(), mime: blob.type }
  } finally {
    URL.revokeObjectURL(url)
  }
}
