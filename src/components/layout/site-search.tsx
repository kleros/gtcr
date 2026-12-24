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
 * leads the controls on the right. The dashboard shows it as a field, under
 * the title (SiteSearchField). The app bar holds one dialog and one shortcut
 * (useSiteSearch) for all of them. The dialog's code loads the first time it
 * opens.
 */

const SiteSearchDialog = lazy(() => import('./site-search-dialog'))

/** Asks the app bar to open its search, from any part of a page. */
const OPEN_EVENT = 'curate:open-search'
const openSiteSearch = () => window.dispatchEvent(new Event(OPEN_EVENT))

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
    window.addEventListener(OPEN_EVENT, show)
    return () => window.removeEventListener(OPEN_EVENT, show)
  }, [show])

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

/*
 * The search as a field in the page. It is a button: what is typed goes into
 * the dialog, where the results are, so nothing is typed twice.
 */
const Field = styled.button`
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  height: 52px;
  padding: 0 14px 0 16px;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-well);
  background: color-mix(in srgb, var(--color-surface) 72%, transparent);
  color: var(--color-muted);
  font-size: 15px;
  line-height: 20px;
  text-align: left;
  cursor: text;
  transition:
    border-color var(--motion),
    background var(--motion);

  > svg {
    flex: 0 0 auto;
  }

  > span {
    flex: 1 1 auto;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &:hover {
    border-color: color-mix(
      in srgb,
      var(--color-primary) 60%,
      var(--color-border-strong)
    );
    background: var(--color-surface);
  }
`

/* The shortcut, as a key: only where there is a keyboard. */
const Keys = styled.kbd`
  flex: 0 0 auto;
  padding: 1px 7px;
  border: 1px solid var(--color-border-strong);
  border-radius: 6px;
  color: var(--color-muted);
  font-family: inherit;
  font-size: 12px;
  line-height: 18px;

  @media (hover: none), (max-width: 560px) {
    display: none;
  }
`

export const SiteSearchField = ({
  placeholder,
  className,
}: {
  placeholder: string
  className?: string
}) => {
  const mac = isMac()
  return (
    <Field
      type="button"
      className={className}
      aria-haspopup="dialog"
      aria-keyshortcuts={mac ? 'Meta+K' : 'Control+K'}
      onClick={openSiteSearch}
    >
      <CurateIcon name="search" size={18} />
      <span>{placeholder}</span>
      <Keys aria-hidden>{mac ? '⌘K' : 'Ctrl K'}</Keys>
    </Field>
  )
}
