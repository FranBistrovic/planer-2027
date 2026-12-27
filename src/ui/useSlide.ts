import { useLayoutEffect, useRef } from 'react'

const still = matchMedia('(prefers-reduced-motion: reduce)')

/**
 * Kad se redoslijed elemenata s `data-key` promijeni, svaki doklizi sa starog
 * mjesta na novo. Novi elementi se samo pojave.
 */
export function useSlide<T extends HTMLElement>() {
  const list = useRef<T>(null)
  const before = useRef<{ order: string; tops: Map<string, number> }>(undefined)
  useLayoutEffect(() => {
    const items = [...list.current!.children] as HTMLElement[]
    const tops = new Map(items.map((e) => [e.dataset.key!, e.offsetTop]))
    const order = [...tops.keys()].join()
    const previous = before.current
    before.current = { order, tops }
    if (!previous || previous.order === order || still.matches) return
    for (const item of items) {
      const from = previous.tops.get(item.dataset.key!)
      const distance = from === undefined ? 0 : from - item.offsetTop
      if (distance) {
        item.animate([{ transform: `translateY(${distance}px)` }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.3, .8, .4, 1)' })
      }
    }
  })
  return list
}
