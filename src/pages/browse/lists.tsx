import React from 'react'
import styled from 'styled-components'
import { formatAbsolute, formatAgoRough } from 'utils/time'
import ChainLogo from 'components/chain-logo'
import {
  ChainChip,
  SkeletonBlock,
  TableScroller,
  VisuallyHidden,
} from 'components/curate/primitives'
import { CurateIcon } from 'components/curate/icons'
import {
  Count,
  ListCell,
  ListsGrid,
  OpenCount,
  useRowLink,
} from 'components/curate/lists-grid'
import type { DashboardRegistry } from 'pages/dashboard/types'
import {
  chainName,
  createdOn,
  entryCount,
  registryBlurb,
  type BrowseSort,
} from './view'

/*
 * The lists as one table: what each is for under its name, its chain, its
 * size, what is open on it, and how long ago somebody last used it. That
 * last column tells a live list from one of the same name left behind.
 *
 * A heading orders by its column, the largest first. Sorting by newest puts
 * the day a list was created in place of its last request.
 *
 * On a narrower screen the chain moves in front of the description, then
 * stands in for it. A phone keeps the name, the entries and one count: what
 * is open, or what is in court when that is the order.
 */

const LOGO = 36

const Grid = styled(ListsGrid)`
  min-width: 0;
  table-layout: fixed;

  thead th {
    padding: 0 12px;
  }

  tbody td {
    height: 64px;
    padding: 0 12px;
  }

  th:first-child,
  td:first-child {
    padding-left: 18px;
  }

  th:last-child,
  td:last-child {
    padding-right: 20px;
  }

  th[data-col='chain'] {
    width: 136px;
  }

  th[data-col='entries'],
  th[data-col='open'],
  th[data-col='court'] {
    width: 108px;
  }

  th[data-col='when'] {
    width: 156px;
  }

  td.when {
    color: var(--color-muted);
    font-size: 13px;
  }

  @media (max-width: 1100px) {
    [data-full] {
      display: none;
    }
  }

  @media (max-width: 1000px) {
    th[data-col='entries'],
    th[data-col='open'],
    th[data-col='court'] {
      width: 92px;
    }

    th[data-col='when'] {
      width: 140px;
    }
  }

  @media (max-width: 720px) {
    thead th:first-child {
      padding: 0 4px 0 14px;
    }

    tbody td:first-child {
      padding: 11px 4px 11px 14px;
    }

    thead th.num,
    tbody td.num {
      width: 78px;
      padding: 0 14px 0 4px;
    }

    /* The last count is short: what it leaves goes to the name. */
    thead th[data-col='open'] {
      width: 66px;
    }

    thead th[data-col='court'] {
      width: 88px;
    }
  }

  @media (max-width: 359px) {
    thead th.num,
    tbody td.num {
      width: 64px;
      padding: 0 12px 0 2px;
    }

    thead th[data-col='open'] {
      width: 52px;
    }

    thead th[data-col='court'] {
      width: 80px;
    }

    thead th:first-child,
    tbody td:first-child {
      padding-right: 0;
      padding-left: 12px;
    }
  }
`

/*
 * The arrow stands beside the word and takes no room: after it, or before it
 * over figures, so the word stays in line with what is under it.
 */
const SortButton = styled.button`
  position: relative;
  height: 28px;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  letter-spacing: inherit;
  text-transform: inherit;
  cursor: pointer;
  transition: color var(--motion);

  /* A target wider than the word. */
  &::before {
    content: '';
    position: absolute;
    inset: -4px -10px;
  }

  svg {
    position: absolute;
    top: 50%;
    left: calc(100% + 4px);
    margin-top: -6px;
    opacity: 0;
    transition: opacity var(--motion);
  }

  .num > & svg {
    right: calc(100% + 4px);
    left: auto;
  }

  &:hover,
  [aria-sort] > & {
    color: var(--color-text);
  }

  &:hover svg {
    opacity: 0.5;
  }

  [aria-sort] > & svg {
    opacity: 1;
  }

  &:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 4px;
    border-radius: 2px;
  }
`

const About = styled.span`
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  color: var(--color-muted);
  font-size: 13px;
  line-height: 19px;

  > [title] {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* What fits of a description here says nothing: the chain is enough. */
  @media (max-width: 900px) {
    > [title] {
      display: none;
    }
  }

  @media (max-width: 720px) {
    display: none;
  }
`

const Where = styled.span`
  display: none;
  flex: 0 0 auto;
  align-items: center;
  gap: 6px;

  @media (max-width: 1100px) {
    display: inline-flex;
  }

  @media (max-width: 900px) {
    > [aria-hidden] {
      display: none;
    }
  }
`

const day = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})

const Heading = ({
  children,
  sort,
  current,
  onSort,
  hint,
  ...cell
}: {
  children: React.ReactNode
  /** The order this column gives. */
  sort: BrowseSort
  current: BrowseSort
  onSort: (sort: BrowseSort) => void
  /** What the column counts. */
  hint?: string
} & React.ThHTMLAttributes<HTMLTableCellElement>) => (
  <th
    {...cell}
    aria-sort={
      sort === current
        ? sort === 'name'
          ? 'ascending'
          : 'descending'
        : undefined
    }
  >
    <SortButton type="button" title={hint} onClick={() => onSort(sort)}>
      {children}
      <CurateIcon name="chevron-down" size={12} />
    </SortButton>
  </th>
)

export const ListRows = ({
  lists,
  sort,
  onSort,
  now,
}: {
  lists: DashboardRegistry[]
  sort: BrowseSort
  onSort: (sort: BrowseSort) => void
  now: number
}) => {
  const rowLink = useRowLink()
  const newest = sort === 'recent-creation'
  // The one count a phone has room for is the one the order is about.
  const court = sort === 'disputes'
  const wide = (hidden: boolean) => (hidden ? { 'data-wide': '' } : {})

  const when = (registry: DashboardRegistry) => {
    const at = newest ? createdOn(registry) : registry.lastActivityAt
    if (!at) return undefined
    return (
      <time
        dateTime={new Date(at * 1000).toISOString()}
        title={formatAbsolute(at)}
      >
        {newest ? day.format(at * 1000) : formatAgoRough(at, now)}
      </time>
    )
  }

  return (
    <TableScroller>
      <Grid>
        <thead>
          <tr>
            <Heading sort="name" current={sort} onSort={onSort}>
              List
            </Heading>
            <th data-col="chain" data-wide="" data-full="">
              Chain
            </th>
            <Heading
              className="num"
              data-col="entries"
              sort="items"
              current={sort}
              onSort={onSort}
              hint="Entries of any status"
            >
              Entries
            </Heading>
            <Heading
              className="num"
              data-col="open"
              {...wide(court)}
              sort="activity"
              current={sort}
              onSort={onSort}
              hint="Requests that can be challenged"
            >
              Open
            </Heading>
            <Heading
              className="num"
              data-col="court"
              {...wide(!court)}
              sort="disputes"
              current={sort}
              onSort={onSort}
              hint="Challenges a jury has yet to rule on"
            >
              In court
            </Heading>
            <Heading
              className="num"
              data-col="when"
              data-wide=""
              sort={newest ? 'recent-creation' : 'recent-submission'}
              current={sort}
              onSort={onSort}
              hint={
                newest
                  ? 'When the list was created'
                  : 'The latest request to add or remove an entry'
              }
            >
              {newest ? 'Created' : 'Latest request'}
            </Heading>
          </tr>
        </thead>
        <tbody>
          {lists.map((registry) => {
            const about = registryBlurb(registry)
            const at = when(registry)
            return (
              <tr key={registry.id} {...rowLink(registry)}>
                <td>
                  <ListCell
                    registry={registry}
                    size={LOGO}
                    phone={
                      at ?? (newest ? undefined : <span>no requests yet</span>)
                    }
                  >
                    <About>
                      <Where>
                        <ChainLogo chainId={registry.chainId} size={14} />
                        {chainName(registry.chainId)}
                        {about && <span aria-hidden>·</span>}
                      </Where>
                      {about && <span title={about}>{about}</span>}
                    </About>
                  </ListCell>
                </td>
                <td data-wide="" data-full="">
                  <ChainChip chainId={registry.chainId} size="sm" />
                </td>
                <td className="num">
                  <Count value={entryCount(registry)} />
                </td>
                <td className="num" {...wide(court)}>
                  <OpenCount registry={registry} />
                </td>
                <td className="num" {...wide(!court)}>
                  <Count value={registry.disputeCount} />
                </td>
                <td className="num when" data-wide="">
                  {at ?? (
                    <>
                      <Count />
                      <VisuallyHidden>
                        {newest ? 'not known' : 'no requests yet'}
                      </VisuallyHidden>
                    </>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </Grid>
    </TableScroller>
  )
}

/* ---------- While the lists load ---------- */

const NAMES = [128, 172, 148, 210, 124, 236, 160, 190, 140, 176]

/** The table to come, its rows in blocks. */
export const ListRowsSkeleton = () => (
  <TableScroller aria-busy="true">
    <Grid aria-hidden>
      <thead>
        <tr>
          <th>List</th>
          <th data-col="chain" data-wide="" data-full="">
            Chain
          </th>
          <th className="num" data-col="entries">
            Entries
          </th>
          <th className="num" data-col="open">
            Open
          </th>
          <th className="num" data-col="court" data-wide="">
            In court
          </th>
          <th className="num" data-col="when" data-wide="">
            Latest request
          </th>
        </tr>
      </thead>
      <tbody>
        {NAMES.map((width) => (
          <tr key={width}>
            <td>
              <SkeletonLine>
                <SkeletonBlock $height={`${LOGO}px`} />
                <div>
                  <SkeletonBlock $height="13px" style={{ width }} />
                  <SkeletonBlock
                    $height="10px"
                    style={{ width: `${Math.round(width / 3)}%` }}
                  />
                </div>
              </SkeletonLine>
            </td>
            <td data-wide="" data-full="">
              <SkeletonBlock $height="22px" style={{ width: 78 }} />
            </td>
            {[44, 22, 14, 74].map((figure, index) => (
              <td
                key={figure}
                className="num"
                {...(index > 1 ? { 'data-wide': '' } : {})}
              >
                <SkeletonBlock
                  $height="12px"
                  style={{ width: figure, marginLeft: 'auto' }}
                />
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </Grid>
  </TableScroller>
)

const SkeletonLine = styled.div`
  display: grid;
  grid-template-columns: ${LOGO}px minmax(0, 1fr);
  align-items: center;
  gap: 12px;

  > :first-child {
    border-radius: 9px;
  }

  > :last-child {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 8px;
  }

  > :last-child > * {
    max-width: 100%;
  }
`
