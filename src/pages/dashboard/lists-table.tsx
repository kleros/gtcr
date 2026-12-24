import React, { useMemo, useState } from 'react'
import styled from 'styled-components'
import { Link } from 'react-router-dom'
import {
  ChainLabel,
  SegmentedControl,
  SkeletonBlock,
  Small,
  TableScroller,
} from 'components/curate/primitives'
import { CurateIcon } from 'components/curate/icons'
import {
  Count,
  ListCell,
  ListsGrid,
  OpenCount,
  useRowLink,
} from 'components/curate/lists-grid'
import { readerNames, readersOf } from 'config/list-readers'
import { formatInt } from './board-rows'
import { SectionHead, SectionTitle } from './section'
import type { DashboardRegistry } from './types'
import { entryCount, mostActive, newestVerified } from './view'

/*
 * The lists, as one table with two readings: the most active, and the ones
 * Kleros verified, newest first. Browse has them all.
 */

type Reading = 'active' | 'verified'

const READINGS: { value: Reading; label: string }[] = [
  { value: 'active', label: 'Most active' },
  { value: 'verified', label: 'Kleros Verified' },
]

const ACTIVE_ROWS = 8
const VERIFIED_ROWS = 12

const monthYear = new Intl.DateTimeFormat('en-GB', {
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})

const Tools = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 20px;

  @media (max-width: 560px) {
    justify-content: space-between;
    width: 100%;
  }
`

const All = styled(Link)`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 32px;
  color: var(--color-muted);
  font-size: 14px;
  font-weight: 500;
  text-decoration: none;

  &:hover {
    color: var(--color-text);
  }

  &:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 2px;
    border-radius: 4px;
  }
`

/* What sets these lists apart from any other: somebody reads them. A phone
   leaves it to the logos above and to the list's own page. */
const Readers = styled(Small)`
  @media (max-width: 560px) {
    display: none;
  }
`

const ReadBy = ({ registry }: { registry: DashboardRegistry }) => {
  const readers = readersOf(registry.chainId, registry.address)
  return readers.length > 0 ? (
    <Readers $muted>Read by {readerNames(readers)}</Readers>
  ) : null
}

export const ListsTable = ({
  lists,
  open,
  loading,
  browseHref,
  missing,
}: {
  /** The lists in scope. */
  lists: DashboardRegistry[]
  /**
   * What can be challenged on each list, by chain and address; without the
   * challenge periods, a list's open requests not in court stand in.
   */
  open?: Map<string, number>
  loading: boolean
  browseHref: (params: string) => string
  /** Chains whose lists did not load ("Gnosis"). */
  missing?: string
}) => {
  const rowLink = useRowLink()
  const [reading, setReading] = useState<Reading>('active')
  const verified = useMemo(() => newestVerified(lists), [lists])
  const active = useMemo(() => mostActive(lists).slice(0, ACTIVE_ROWS), [lists])
  const since = reading === 'verified'
  const rows = since ? verified.slice(0, VERIFIED_ROWS) : active
  const columns = since ? 6 : 5

  return (
    <section aria-label="Lists">
      <SectionHead>
        <SectionTitle>Lists</SectionTitle>
        <Tools>
          <SegmentedControl<Reading>
            ariaLabel="Lists shown"
            size="sm"
            value={reading}
            onChange={setReading}
            options={READINGS}
          />
          <All
            to={browseHref(
              since ? 'trust=verified' : 'trust=all&sort=activity',
            )}
          >
            {since
              ? 'All verified'
              : loading || missing
                ? 'All lists'
                : `All ${formatInt(lists.length)}`}
            <CurateIcon name="arrow" size={13} />
          </All>
        </Tools>
      </SectionHead>
      {loading ? (
        <SkeletonBlock $height="492px" />
      ) : (
        <TableScroller>
          <ListsGrid>
            <thead>
              <tr>
                <th>List</th>
                <th data-wide="">Chain</th>
                {since && <th data-wide="">Verified</th>}
                <th className="num">Entries</th>
                <th className="num" title="Requests nobody has challenged">
                  Open
                </th>
                <th className="num" data-wide="">
                  In court
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((registry) => (
                <tr key={registry.id} {...rowLink(registry)}>
                  <td>
                    <ListCell registry={registry}>
                      <ReadBy registry={registry} />
                    </ListCell>
                  </td>
                  <td data-wide="">
                    <ChainLabel chainId={registry.chainId} />
                  </td>
                  {since && (
                    <td data-wide="">
                      <Small $muted>
                        {registry.verifiedAt
                          ? monthYear.format(registry.verifiedAt * 1000)
                          : '—'}
                      </Small>
                    </td>
                  )}
                  <td className="num">{formatInt(entryCount(registry))}</td>
                  <td className="num">
                    <OpenCount
                      registry={registry}
                      value={
                        open &&
                        (open.get(`${registry.chainId}:${registry.address}`) ??
                          0)
                      }
                    />
                  </td>
                  <td className="num" data-wide="">
                    <Count value={registry.disputeCount} />
                  </td>
                </tr>
              ))}
              {(missing || rows.length === 0) && (
                <tr>
                  <td colSpan={columns}>
                    <Small $muted>
                      {missing
                        ? `${missing} lists did not load`
                        : 'No Kleros Verified list yet'}
                    </Small>
                  </td>
                </tr>
              )}
            </tbody>
          </ListsGrid>
        </TableScroller>
      )}
    </section>
  )
}
