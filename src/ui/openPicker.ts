import type { MouseEvent } from 'react'

/** Otvara izvorni birač dodirom bilo gdje na polju, ne samo na njegovoj ikoni. */
export function openPicker(e: MouseEvent<HTMLInputElement>) {
  try {
    e.currentTarget.showPicker()
  } catch {
    // Preglednik birač otvara sam ili ga nema; upis tipkovnicom radi svejedno.
  }
}
