import React, {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react'
import styled from 'styled-components'
import { CurateIcon } from 'components/curate/icons'
import useUrlChainId from 'hooks/use-url-chain-id'
import { BarIconButton } from './app-bar-controls'

/*
 * The app bar's search (the Scout review's lookup, options A and F as
 * Fortunato asked): a magnifier, and ⌘K or Ctrl K anywhere, open a centred
 * dialog that finds lists, entries on every list and an address's profile.
 * The magnifier is the first item inside the navigation pill, never lit
 * (Fortunato, 14 Dec); on phones, where the pill folds into the menu, it
 * stays in the bar beside the logo. The app bar holds one dialog
 * and one shortcut (useSiteSearch) for both buttons. The dialog's code
 * loads the first time it opens.
 */

const SiteSearchDialog = lazy(() => import('./site-search-dialog'))

const isMac = () =>
  typeof navigator !== 'undefined' &&
  /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)

/**
 * The search's dialog and its shortcut, once for the app bar: `show` opens
 * the dialog, which the bar renders as `dialog`.
 */
export const useSiteSearch = () => {
  const [open, setOpen] = useState(false)
  // Mounted once opened, so closing keeps the last search for next time.
  const [loaded, setLoaded] = useState(false)
  const pageChainId = useUrlChainId()

  const show = useCallback(() => {
    setLoaded(true)
    setOpen(true)
  }, [])

  useEffect(() => {
    // ⌘K on a Mac (where Ctrl K deletes to the end of a line in any text
    // field), Ctrl K elsewhere. Autofill sends keydown events with no key.
    const mac = isMac()
    const onKey = (event: KeyboardEvent) => {
      if (
        typeof event.key === 'string' &&
        event.key.toLowerCase() === 'k' &&
        (mac
          ? event.metaKey && !event.ctrlKey
          : event.ctrlKey && !event.metaKey) &&
        !event.altKey &&
        !event.shiftKey
      ) {
        event.preventDefault()
        setLoaded(true)
        setOpen((was) => !was)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // The dialog gives focus back to the magnifier that opened it. If the bar
  // crossed 900px meanwhile (a window snapped, a tablet turned, a page
  // zoomed), that one is hidden now and focus would drop to the page: the
  // magnifier shown now takes it. This runs after the dialog's own hand-back.
  const wasOpen = useRef(false)
  useEffect(() => {
    if (open) {
      wasOpen.current = true
      return
    }
    if (!wasOpen.current) return
    wasOpen.current = false
    const active = document.activeElement
    const landed =
      active instanceof HTMLElement &&
      active !== document.body &&
      !active.closest('[role="dialog"]') &&
      active.getClientRects().length > 0
    if (landed) return
    const shown = [
      ...document.querySelectorAll<HTMLElement>('[data-site-search]'),
    ].find((button) => button.getClientRects().length > 0)
    shown?.focus({ preventScroll: true })
  }, [open])

  const dialog = loaded ? (
    <Suspense fallback={null}>
      <SiteSearchDialog
        open={open}
        onClose={() => setOpen(false)}
        pageChainId={pageChainId}
      />
    </Suspense>
  ) : null

  return { show, dialog }
}

/*
 * The pill's magnifier: an item of the pill as its sections are (32px tall,
 * muted, the text colour on hover, the same focus ring), but never the lit
 * thumb, which marks only where the reader is.
 */
const PillButton = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 36px;
  height: 32px;
  padding: 0;
  border: 0;
  border-radius: var(--radius-pill);
  background: transparent;
  color: var(--color-muted);
  cursor: pointer;
  transition: color var(--motion);

  &:hover {
    color: var(--color-text);
  }

  &:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: -2px;
  }
`

/** The magnifier that opens the search: in the pill, or in the bar. */
export const SiteSearchButton = ({
  place,
  onClick,
}: {
  place: 'pill' | 'bar'
  onClick: () => void
}) => {
  const mac = isMac()
  const Button = place === 'pill' ? PillButton : BarIconButton
  return (
    <Button
      type="button"
      aria-label="Search"
      aria-haspopup="dialog"
      aria-keyshortcuts={mac ? 'Meta+K' : 'Control+K'}
      title={`Search (${mac ? '⌘K' : 'Ctrl K'})`}
      data-site-search=""
      onClick={onClick}
    >
      <CurateIcon name="search" size={place === 'pill' ? 17 : 19} />
    </Button>
  )
}
