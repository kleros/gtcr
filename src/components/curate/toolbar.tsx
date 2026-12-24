import React from 'react'
import styled from 'styled-components'
import { SearchField, VisuallyHidden } from './primitives'
import { CurateIcon } from './icons'

/*
 * The row over a table that narrows and orders it: the search first, the
 * filters beside it, and the order at the far end. On a phone the search has
 * a line of its own and the rest shares the next. The order in the page is
 * the order on screen at every width, so Tab never jumps back.
 */

/** Where the toolbar gives the search a line of its own. */
export const TOOLBAR_NARROW = '(max-width: 720px)'

const integer = new Intl.NumberFormat('en-US')

export const Toolbar = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin: 16px 0;

  @media ${TOOLBAR_NARROW} {
    gap: 10px 8px;
    margin: 14px 0;
  }
`

/** What stands at the far end of the line it is on. */
export const ToolbarEnd = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  margin-left: auto;
`

/**
 * After a page change, the list's top (its toolbar) back in view: the pager
 * at the foot of a long list would otherwise leave the reader at the bottom
 * of the new rows. Only when the toolbar is out of view under the app bar
 * (html's scroll-padding-top, which scrollIntoView keeps clear too); instant
 * under reduced motion.
 */
export const scrollToToolbar = (toolbar: HTMLElement | null) => {
  if (!toolbar) return
  const clearance =
    Number.parseFloat(
      getComputedStyle(document.documentElement).scrollPaddingTop,
    ) || 0
  if (toolbar.getBoundingClientRect().top >= clearance) return
  const reduced = window.matchMedia?.(
    '(prefers-reduced-motion: reduce)',
  ).matches
  toolbar.scrollIntoView({
    behavior: reduced ? 'auto' : 'smooth',
    block: 'start',
  })
}

const Field = styled(SearchField)`
  flex: 1 1 180px;
  min-width: 0;
  max-width: 420px;
  height: 38px;
  padding: 0 10px 0 14px;

  input {
    text-overflow: ellipsis;
  }

  /* The button beside it clears the field; the browser's own would too. */
  input::-webkit-search-cancel-button {
    display: none;
  }

  @media ${TOOLBAR_NARROW} {
    flex-basis: 100%;
    max-width: none;
    height: 44px;
  }
`

const Found = styled.span`
  flex: 0 0 auto;
  color: var(--color-muted);
  font-size: 13px;
  line-height: 18px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
`

/* What it looked through gives way first where the field is short. */
const Of = styled.span`
  @media (max-width: 359px) {
    display: none;
  }
`

const Clear = styled.button`
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  padding: 0;
  border: 0;
  border-radius: var(--radius-pill);
  background: transparent;
  color: var(--color-muted);
  cursor: pointer;

  &:hover {
    background: var(--color-surface);
    color: var(--color-text);
  }
`

/** The search, with how much it found and a button that clears it. */
export const ToolbarSearch = ({
  value,
  onChange,
  placeholder,
  found,
  foundCapped = false,
  total,
}: {
  value: string
  onChange: (value: string) => void
  placeholder: string
  /** How many the search found; none while it runs. */
  found?: number
  /** There may be more than were found: "100+". */
  foundCapped?: boolean
  /** How many it looked through, when that is known: "40 of 7,475". */
  total?: number
}) => (
  <Field>
    <CurateIcon name="search" size={16} />
    <input
      type="search"
      aria-label={placeholder}
      placeholder={placeholder}
      value={value}
      autoComplete="off"
      spellCheck={false}
      onChange={(event) => onChange(event.currentTarget.value)}
    />
    {/* Kept in place while empty, so a screen reader hears it change. */}
    <Found role="status">
      {value.trim() && found !== undefined && (
        <>
          {integer.format(found)}
          {foundCapped ? '+' : ''}
          {total !== undefined && total >= found && (
            <Of> of {integer.format(total)}</Of>
          )}
          <VisuallyHidden> found</VisuallyHidden>
        </>
      )}
    </Found>
    {value && (
      <Clear
        type="button"
        aria-label="Clear the search"
        onClick={(event) => {
          // The button goes with the text: the field keeps the focus.
          event.currentTarget.closest('label')?.querySelector('input')?.focus()
          onChange('')
        }}
      >
        <CurateIcon name="close" size={13} />
      </Clear>
    )}
  </Field>
)
