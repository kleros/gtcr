import { useCallback, useState } from 'react'

export type ListLayout = 'table' | 'cards'

const PREFIX = 'curatevision-layout:'

const isLayout = (value: unknown): value is ListLayout =>
  value === 'table' || value === 'cards'

/**
 * A list's layout as the visitor last chose it, kept per key in this
 * browser. Anything else found there (the rows layout the pages once
 * offered) reads as the fallback.
 */
const useStoredLayout = (key: string, fallback: ListLayout = 'table') => {
  const [layout, setLayoutState] = useState<ListLayout>(() => {
    try {
      const saved = localStorage.getItem(PREFIX + key)
      if (isLayout(saved)) return saved
    } catch {
      // Storage can be blocked; use the fallback.
    }
    return fallback
  })
  const setLayout = useCallback(
    (next: ListLayout) => {
      setLayoutState(next)
      try {
        localStorage.setItem(PREFIX + key, next)
      } catch {
        // Storage can be blocked; the choice then lasts for the session.
      }
    },
    [key],
  )
  return [layout, setLayout] as const
}

export const LAYOUT_OPTIONS: {
  value: ListLayout
  label: string
  icon: 'list' | 'grid'
}[] = [
  { value: 'table', label: 'Table', icon: 'list' },
  { value: 'cards', label: 'Cards', icon: 'grid' },
]

export default useStoredLayout
