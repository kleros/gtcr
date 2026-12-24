import React, { useCallback, useEffect, useRef } from 'react'
import styled from 'styled-components'
import { CurateIcon } from 'components/curate/icons'
import {
  EntryPicture,
  EntryRowLink,
  EntryRows,
  EntryWords,
  RowTag,
} from 'components/curate/entry-line'
import {
  Button,
  SearchField,
  SegmentedControl,
  SkeletonBlock,
  Surface,
  VisuallyHidden,
} from 'components/curate/primitives'
import { formatCoin } from 'pages/dashboard/board-rows'
import { formatAbsolute, formatAgo, formatDuration } from 'utils/time'
import { listKey } from './data'
import type { ReviewRow, ReviewSort } from './view'

/*
 * The open requests, one row each: the entry's own name, what it is about,
 * when it was submitted (or, in that order, how long a challenge can still
 * reach it) and what one would win. On a wide
 * screen the queue stands beside the entry and scrolls on its own; on a
 * narrow one it is the page, and a row opens its entry in its place.
 */

const DAY = 86_400

const Pane = styled(Surface)`
  position: sticky;
  top: calc(var(--app-bar-height) + 16px);
  display: flex;
  flex-direction: column;
  min-width: 0;
  max-height: calc(100vh - var(--app-bar-height) - 32px);
  max-height: calc(100dvh - var(--app-bar-height) - 32px);
  overflow: hidden;

  @media (max-width: 1000px) {
    position: static;
    max-height: none;
  }
`

const Head = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  border-bottom: 1px solid var(--glass-border);
`

const Search = styled(SearchField)`
  height: 38px;
  padding: 0 12px;
  border-radius: 10px;

  @media (pointer: coarse) {
    height: 44px;
  }
`

const Found = styled.span`
  color: var(--color-muted);
  font-size: 13px;
  font-variant-numeric: tabular-nums;
`

const Options = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 34px;
`

const Hide = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 32px;
  padding: 0 10px;
  border: 1px solid transparent;
  border-radius: var(--radius-pill);
  background: none;
  color: var(--color-muted);
  font-family: inherit;
  font-size: 13px;
  line-height: 18px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  cursor: pointer;

  &:hover {
    color: var(--color-text);
    background: var(--color-raised);
  }

  &[aria-pressed='true'] {
    border-color: color-mix(in srgb, var(--color-primary) 55%, transparent);
    background: var(--color-primary-soft);
    color: var(--color-text);
  }

  &:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 2px;
  }
`

const Scroller = styled.div`
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  scrollbar-width: thin;

  @media (max-width: 1000px) {
    overflow: visible;
  }
`

const Rows = styled(EntryRows)`
  > li {
    /* Hundreds of rows: those off screen are not laid out. */
    content-visibility: auto;
    contain-intrinsic-size: auto 61px;
  }
`

const RowLink = styled(EntryRowLink)`
  position: relative;
  padding: 9px 14px;

  &[data-current] {
    background: var(--color-primary-soft);
  }

  &[data-current]::before {
    content: '';
    position: absolute;
    inset: 0 auto 0 0;
    width: 2px;
    background: var(--color-primary);
  }

  /* A checked entry steps back; its words stay readable. */
  &[data-checked]:not([data-current]) {
    > :first-child {
      opacity: 0.55;
    }

    > :nth-child(2) > :first-child {
      color: var(--color-muted);
      font-weight: 400;
    }
  }
`

const Side = styled.span`
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  color: var(--color-muted);
  font-size: 12px;
  line-height: 18px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;

  > strong {
    color: var(--color-text);
    font-size: 13px;
    line-height: 20px;
    font-weight: 500;
  }

  > strong[data-later] {
    color: var(--color-muted);
    font-weight: 400;
  }

  > [data-check] {
    display: inline-flex;
    align-items: center;
    gap: 4px;

    svg {
      color: var(--status-registered);
    }
  }
`

const Empty = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 10px;
  padding: 24px 16px;
  color: var(--color-muted);
  font-size: 14px;
  line-height: 20px;
`

/** Rows a phone draws at first, and adds at a time. */
export const QUEUE_PAGE = 30

const More = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  border-top: 1px solid var(--glass-border);
  color: var(--color-muted);
  font-size: 13px;
  font-variant-numeric: tabular-nums;
`

const SkeletonRow = styled.li`
  display: grid;
  grid-template-columns: 36px minmax(0, 1fr) 48px;
  align-items: center;
  gap: 12px;
  height: 60px;
  padding: 0 14px;
`

export const QueueSkeleton = ({ count = 12 }: { count?: number }) => (
  <EntryRows aria-hidden>
    {Array.from({ length: count }, (_, index) => (
      <SkeletonRow key={index}>
        <SkeletonBlock $height="36px" />
        <SkeletonBlock $height="14px" $width={`${70 - (index % 3) * 12}%`} />
        <SkeletonBlock $height="14px" />
      </SkeletonRow>
    ))}
  </EntryRows>
)

const Row = React.memo(
  ({
    row,
    href,
    logo,
    list,
    current,
    tabbable,
    checked,
    own,
    newcomer,
    sort,
    wide,
    now,
    onOpen,
  }: {
    row: ReviewRow
    href: string
    logo?: string
    /** The list's name; left out where one list is chosen. */
    list?: string
    current: boolean
    tabbable: boolean
    checked: boolean
    own: boolean
    /** Its submitter has sent few requests so far. */
    newcomer: boolean
    sort: ReviewSort
    wide: boolean
    now: number
    onOpen: (key: string) => void
  }) => {
    const { entry, end } = row
    const left = end === undefined ? undefined : Math.max(0, end - now)
    return (
      <RowLink
        to={href}
        // Beside the entry a row changes what the page shows; on its own
        // page it opens one, and Back returns here.
        replace={wide}
        preventScrollReset
        data-key={row.key}
        data-current={current && wide ? '' : undefined}
        data-checked={checked ? '' : undefined}
        aria-current={current && wide ? 'true' : undefined}
        tabIndex={tabbable ? undefined : -1}
        onClick={() => onOpen(row.key)}
      >
        <EntryPicture entry={entry.line} logo={logo} seed={entry.registry} />
        <EntryWords
          entry={entry.line}
          list={list}
          tag={
            own ? (
              <RowTag data-tone="primary">Yours</RowTag>
            ) : entry.removal ? (
              <RowTag>Removal</RowTag>
            ) : newcomer ? (
              <RowTag title="Fewer than 20 requests so far. Newer submitters are wrong more often.">
                New submitter
              </RowTag>
            ) : undefined
          }
        />
        <Side>
          <strong
            data-later={
              (
                sort === 'newest'
                  ? now - entry.submittedAt >= DAY
                  : left === undefined || left >= DAY
              )
                ? ''
                : undefined
            }
            title={
              end === undefined
                ? 'Its challenge period did not load'
                : `Closes ${formatAbsolute(end)}`
            }
          >
            {sort === 'newest' ? (
              formatAgo(entry.submittedAt, now)
            ) : (
              <>
                {left === undefined ? '—' : formatDuration(left)}
                <VisuallyHidden> left</VisuallyHidden>
              </>
            )}
          </strong>
          {checked ? (
            <span data-check="">
              <CurateIcon name="check" size={12} />
              Checked
            </span>
          ) : (
            <span title="Bounty">
              {formatCoin(entry.deposit, entry.chainId)}
            </span>
          )}
        </Side>
      </RowLink>
    )
  },
)
Row.displayName = 'ReviewRow'

export const Queue = ({
  rows,
  loading,
  hrefOf,
  titles,
  logos,
  single,
  current,
  isChecked,
  isOwn,
  isNewcomer,
  wide,
  now,
  search,
  onSearch,
  searchRef,
  sort,
  onSort,
  checkedCount,
  hideChecked,
  onHideChecked,
  shown,
  onShowMore,
  onOpen,
  onStep,
  empty,
  className,
}: {
  rows: ReviewRow[]
  loading: boolean
  hrefOf: (key: string) => string
  /** The lists' names and logos, by listKey. */
  titles: Map<string, string>
  logos?: Record<string, string | undefined>
  /** One list is chosen: its name is not repeated on every row. */
  single: boolean
  current?: string
  isChecked: (row: ReviewRow) => boolean
  isOwn: (row: ReviewRow) => boolean
  isNewcomer: (row: ReviewRow) => boolean
  /** The queue stands beside the entry. */
  wide: boolean
  now: number
  search: string
  onSearch: (value: string) => void
  searchRef: React.RefObject<HTMLInputElement>
  sort: ReviewSort
  onSort: (sort: ReviewSort) => void
  /** Rows of this queue marked as checked, shown or not. */
  checkedCount: number
  hideChecked: boolean
  onHideChecked: (hide: boolean) => void
  /** How many rows a phone draws, and the way to draw more. */
  shown: number
  onShowMore: () => void
  onOpen: (key: string) => void
  /** Up or down one row, from the arrow keys. */
  onStep: (by: 1 | -1) => void
  /** What stands in the rows' place when there are none. */
  empty: React.ReactNode
  className?: string
}) => {
  const scroller = useRef<HTMLDivElement>(null)

  // The open entry's row stays in view, moving the queue and never the page.
  const reveal = useCallback(() => {
    const box = scroller.current
    const row = box?.querySelector<HTMLElement>('[data-current]')
    if (!box || !row) return
    const a = box.getBoundingClientRect()
    const b = row.getBoundingClientRect()
    if (b.top < a.top) box.scrollTop -= a.top - b.top + 8
    else if (b.bottom > a.bottom) box.scrollTop += b.bottom - a.bottom + 8
  }, [])
  const filled = rows.length > 0
  useEffect(() => {
    if (wide && filled) reveal()
  }, [wide, filled, current, reveal])

  const step = (event: React.KeyboardEvent) => {
    if (!wide || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return
    event.preventDefault()
    onStep(event.key === 'ArrowDown' ? 1 : -1)
    // The row that opens takes the focus, so the next press goes on from it.
    requestAnimationFrame(() =>
      scroller.current
        ?.querySelector<HTMLElement>('[data-current]')
        ?.focus({ preventScroll: true }),
    )
  }
  const reachable = rows.some((row) => row.key === current)
  const drawn = wide ? rows : rows.slice(0, shown)
  const more = Math.min(QUEUE_PAGE, rows.length - drawn.length)

  return (
    <Pane
      as="section"
      $padding="none"
      aria-label="Open requests"
      className={className}
    >
      <Head>
        <Search>
          <CurateIcon name="search" size={16} />
          <input
            ref={searchRef}
            type="search"
            value={search}
            placeholder="Name, address or domain"
            aria-label="Search the open requests"
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => onSearch(event.target.value)}
          />
          {search.trim() && !loading && (
            <Found role="status">
              {rows.length}
              <VisuallyHidden> found</VisuallyHidden>
            </Found>
          )}
        </Search>
        <Options>
          <SegmentedControl<ReviewSort>
            ariaLabel="Order"
            size="sm"
            value={sort}
            onChange={onSort}
            options={[
              { value: 'newest', label: 'Newest' },
              { value: 'closing', label: 'Closing soonest' },
            ]}
          />
          {checkedCount > 0 && (
            <Hide
              type="button"
              aria-pressed={hideChecked}
              title="Checked entries are marked in this browser only"
              onClick={() => onHideChecked(!hideChecked)}
            >
              Hide {checkedCount} checked
            </Hide>
          )}
        </Options>
      </Head>
      <Scroller ref={scroller}>
        {loading ? (
          <QueueSkeleton />
        ) : rows.length === 0 ? (
          <Empty>{empty}</Empty>
        ) : (
          /* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- the arrow keys move between the links inside */
          <Rows
            aria-label={
              sort === 'closing'
                ? 'Open requests, closing soonest first'
                : 'Open requests, newest first'
            }
            onKeyDown={step}
          >
            {drawn.map((row, index) => (
              <li key={row.key}>
                <Row
                  row={row}
                  href={hrefOf(row.key)}
                  logo={logos?.[listKey(row.entry.chainId, row.entry.registry)]}
                  list={
                    single
                      ? undefined
                      : titles.get(
                          listKey(row.entry.chainId, row.entry.registry),
                        )
                  }
                  current={row.key === current}
                  // One stop for Tab beside the entry: the open row, or the
                  // first when none of these is open. The arrows do the rest.
                  tabbable={
                    !wide || (reachable ? row.key === current : index === 0)
                  }
                  checked={isChecked(row)}
                  own={isOwn(row)}
                  newcomer={isNewcomer(row)}
                  sort={sort}
                  wide={wide}
                  now={now}
                  onOpen={onOpen}
                />
              </li>
            ))}
          </Rows>
        )}
        {!loading && more > 0 && (
          <More>
            <span>
              {drawn.length} of {rows.length} shown
            </span>
            <Button type="button" $variant="secondary" onClick={onShowMore}>
              Show {more} more
            </Button>
          </More>
        )}
      </Scroller>
    </Pane>
  )
}

export default Queue
