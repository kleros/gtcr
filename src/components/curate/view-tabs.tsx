import React, { useLayoutEffect, useRef } from 'react'
import styled from 'styled-components'
import { Link } from 'react-router-dom'
import { SkeletonBlock, StatusDot } from './primitives'
import { lamp } from 'components/ui/kit-styles'
import type { ListView } from './list-views'

/*
 * A list's views as tabs, each with how many entries it holds: the list's
 * figures and its status filter are one row, so every count can be opened.
 * They are links (a view is an address of its own), one of them current.
 *
 * On a narrow screen the row scrolls sideways, fading where it goes on, and
 * the current tab is brought into sight.
 */

const Nav = styled.nav`
  position: relative;
  box-shadow: inset 0 -1px 0 var(--glass-border);

  > ul {
    display: flex;
    gap: 26px;
    margin: 0;
    padding: 0;
    overflow-x: auto;
    list-style: none;
    scrollbar-width: none;

    &::-webkit-scrollbar {
      display: none;
    }
  }

  @media (max-width: 720px) {
    /* To the edges of the screen, so what is cut off reads as more. */
    margin: 0 calc(-1 * var(--horizontal-padding));

    > ul {
      gap: 22px;
      padding: 0 var(--horizontal-padding);
      scroll-padding: 0 var(--horizontal-padding);
    }
  }
`

const Tab = styled(Link)`
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 44px;
  color: var(--color-muted);
  font-size: 14px;
  line-height: 20px;
  font-weight: 500;
  text-decoration: none;
  white-space: nowrap;
  transition: color var(--motion);

  b {
    color: var(--color-faint);
    font-size: 13px;
    font-weight: 500;
    font-variant-numeric: tabular-nums;
    transition: color var(--motion);
  }

  &:hover,
  &[aria-current] {
    color: var(--color-text);
  }

  &:hover b,
  &[aria-current] b {
    color: var(--color-muted);
  }

  &::after {
    content: '';
    position: absolute;
    right: 0;
    bottom: 0;
    left: 0;
    height: 2px;
    border-radius: 2px 2px 0 0;
    background: transparent;
    transition: background var(--motion);
  }

  &:hover::after {
    background: var(--color-border-strong);
  }

  &[aria-current]::after {
    ${lamp}
  }

  &:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: -4px;
    border-radius: 8px;
  }
`

const integer = new Intl.NumberFormat('en-US')

export const ViewTabs = ({
  views,
  current,
  searchOf,
  label = 'Status',
  counting = false,
}: {
  views: ListView[]
  /** The current view's key. */
  current: string
  /** The query string each view is at. */
  searchOf: (view: ListView) => string
  /** What the tabs choose, for a screen reader. */
  label?: string
  /** The counts are on their way: each tab keeps the place of its own. */
  counting?: boolean
}) => {
  const row = useRef<HTMLUListElement>(null)
  // A link into a view further along starts with its tab in sight. Only
  // sideways: the page itself stays where it is.
  useLayoutEffect(() => {
    const node = row.current
    const tab = node?.querySelector<HTMLElement>('[aria-current]')
    if (!node || !tab || node.scrollWidth <= node.clientWidth) return
    const left = tab.offsetLeft
    const right = left + tab.offsetWidth
    const edge = 48
    if (
      left < node.scrollLeft + edge ||
      right > node.scrollLeft + node.clientWidth - edge
    )
      node.scrollLeft = left - (node.clientWidth - tab.offsetWidth) / 2
  }, [current])

  return (
    <Nav aria-label={label}>
      <ul ref={row}>
        {views.map((view) => (
          <li key={view.key}>
            <Tab
              to={{ search: searchOf(view) }}
              aria-current={view.key === current ? 'true' : undefined}
              title={view.hint}
            >
              {view.tone && !!view.count && (
                <StatusDot $tone={view.tone} aria-hidden />
              )}
              {view.icon}
              {view.label}
              {counting && view.count === undefined && (
                <SkeletonBlock $height="10px" style={{ width: 20 }} />
              )}
              {view.count !== undefined && (
                <b>
                  {integer.format(view.count)}
                  {view.capped ? '+' : ''}
                </b>
              )}
            </Tab>
          </li>
        ))}
      </ul>
    </Nav>
  )
}

export default ViewTabs
