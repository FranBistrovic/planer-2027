/** `blocked`: preglednik traži novi dodir, jer je priprema datoteke predugo trajala. */
export type SaveResult = 'saved' | 'cancelled' | 'blocked'

/**
 * Na iPadu otvara izbornik za dijeljenje ("Spremi u Datoteke"), a drugdje preuzima
 * datoteku. Za preuzimanje preglednik ne javlja je li odbijeno, pa vrijedi kao spremljeno.
 */
export async function saveFile(file: File): Promise<SaveResult> {
  // Mac također može dijeliti, ali ondje je preuzimanje uobičajeno; dodirni zaslon ima samo iPad.
  if (navigator.maxTouchPoints > 1 && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return 'saved'
    } catch (error) {
      const name = error instanceof DOMException ? error.name : ''
      if (name === 'AbortError') return 'cancelled'
      if (name === 'NotAllowedError') return 'blocked'
      throw error
    }
  }
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = file.name
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
  return 'saved'
}
