import { useEffect, useRef } from 'react'
import { track, type EventName, type EventProps } from 'utils/analytics'

/** Counts an event at most once for as long as the component is on the page. */
export const useTrackOnce = (name: EventName, props?: EventProps) => {
  const sent = useRef(false)
  return () => {
    if (sent.current) return
    sent.current = true
    track(name, props)
  }
}

/**
 * Counts that a page was opened. `ready` holds it back until the page knows
 * what it shows: a list's kind, or that the chain is one Curate runs on.
 */
const useTrackView = (name: EventName, props?: EventProps, ready = true) => {
  const count = useTrackOnce(name, props)
  useEffect(() => {
    if (ready) count()
  })
}

export default useTrackView
