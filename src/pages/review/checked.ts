import { useCallback, useEffect, useState } from 'react'
import { readStoredDraft, writeStoredDraft } from 'utils/stored-draft'

/*
 * The entries this reader has looked at and found right. Nothing on chain
 * records that: an entry nobody challenges is registered by itself. The
 * marks live in this browser only, so a queue of hundreds can be left and
 * picked up again, and they are dropped after a while: no challenge period
 * lasts that long.
 */

const KEY = 'curate-review-checked'
const KEEP_MS = 60 * 24 * 60 * 60 * 1000

/** When each entry was marked, by its request's id. */
type Marks = Record<string, number>

const readMarks = (): Marks => {
  const stored = readStoredDraft(KEY)
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return {}
  const oldest = Date.now() - KEEP_MS
  return Object.fromEntries(
    Object.entries(stored).filter(
      (entry): entry is [string, number] =>
        typeof entry[1] === 'number' && entry[1] > oldest,
    ),
  )
}

export const useChecked = () => {
  const [marks, setMarks] = useState(readMarks)

  // Another tab's marks show here too.
  useEffect(() => {
    const follow = (event: StorageEvent) => {
      if (event.key === KEY || event.key === null) setMarks(readMarks())
    }
    window.addEventListener('storage', follow)
    return () => window.removeEventListener('storage', follow)
  }, [])

  const mark = useCallback((id: string, checked: boolean) => {
    // Read again first: another tab may have marked something since.
    const next = readMarks()
    if (checked) next[id] = Date.now()
    else delete next[id]
    writeStoredDraft(KEY, next)
    setMarks(next)
  }, [])

  return { marks, mark }
}
