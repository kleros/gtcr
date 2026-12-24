import React, { useMemo, useState } from 'react'
import styled from 'styled-components'
import { Link, useNavigate } from 'react-router-dom'
import {
  ChainChip,
  SegmentedControl,
  SkeletonBlock,
  Small,
  Table,
  TableScroller,
  VisuallyHidden,
} from 'components/curate/primitives'
import { CurateIcon } from 'components/curate/icons'
import { VerifiedBadge } from 'components/curate/verified-badge'
import { KindTag } from 'components/curate/stake-tag'
import ChainLogo from 'components/chain-logo'
import { Avatar as ListLogo } from 'pages/browse/avatar'
import { formatInt } from './board-rows'
import { SectionHead, SectionTitle } from './section'
import type { DashboardRegistry } from './types'
import {
  chainInfo,
  entryCount,
  newestVerified,
  registryHref,
  sortRegistries,
} from './view'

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

/*
 * A phone keeps the name, the entries and what is open: the chain goes under
 * the name, and nothing hides behind a sideways scroll.
 */
const Lists = styled(Table)`
  tbody td {
    height: 56px;
    font-size: 14px;
  }

  [data-phone] {
    display: none;
  }

  @media (max-width: 720px) {
    min-width: 0;
    table-layout: fixed;

    [data-wide] {
      display: none;
    }

    th.num,
    td.num {
      width: 72px;
      padding: 0 14px 0 4px;
    }

    th:first-child,
    td:first-child {
      padding: 0 4px 0 14px;
    }

    [data-phone] {
      display: inline-flex;
    }
  }
`

const Name = styled.div`
  display: grid;
  grid-template-columns: 34px minmax(0, 1fr);
  align-items: center;
  gap: 12px;
`

const NameLine = styled.span`
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;

  > a {
    min-width: 0;
    overflow: hidden;
    color: var(--color-text);
    font-weight: 500;
    text-decoration: none;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  > a:hover {
    color: var(--color-primary);
  }
`

const PhoneMeta = styled.span`
  align-items: center;
  gap: 6px;
  color: var(--color-muted);
  font-size: 12px;
  line-height: 16px;
`

/** Nothing to count is a dash the eye passes over, not a column of zeros. */
const Count = ({ value }: { value?: number }) =>
  value ? (
    <>{formatInt(value)}</>
  ) : (
    <span style={{ color: 'var(--color-faint)' }}>
      {value === undefined ? '—' : '0'}
    </span>
  )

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
   * challenge periods, a list's requests nobody has executed yet stand in.
   */
  open?: Map<string, number>
  loading: boolean
  browseHref: (params: string) => string
  /** Chains whose lists did not load ("Gnosis"). */
  missing?: string
}) => {
  const navigate = useNavigate()
  const [reading, setReading] = useState<Reading>('active')
  const verified = useMemo(() => newestVerified(lists), [lists])
  const active = useMemo(
    () => sortRegistries(lists, 'activity').slice(0, ACTIVE_ROWS),
    [lists],
  )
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
          <Lists>
            <thead>
              <tr>
                <th>List</th>
                <th data-wide="">Chain</th>
                {since && <th data-wide="">Verified</th>}
                <th className="num">Entries</th>
                <th className="num" title="Requests that can be challenged">
                  Open
                </th>
                <th className="num" data-wide="">
                  In court
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((registry) => {
                const href = registryHref(registry)
                const chain = chainInfo(registry.chainId)?.name
                return (
                  <tr
                    key={registry.id}
                    data-href={href}
                    onClick={(event) => {
                      // A click on the name is its link's alone, so Cmd or
                      // Ctrl+click opens a tab and nothing else.
                      if ((event.target as HTMLElement).closest('a, button'))
                        return
                      navigate(href)
                    }}
                  >
                    <td>
                      <Name>
                        <ListLogo
                          uri={registry.logoURI}
                          seed={registry.address}
                          size={34}
                        />
                        <div style={{ minWidth: 0 }}>
                          <NameLine>
                            <Link to={href} title={registry.title}>
                              {registry.title}
                            </Link>
                            {registry.trustStatus === 'verified' && (
                              <VerifiedBadge size={16} />
                            )}
                            <KindTag kind={registry.kind} />
                          </NameLine>
                          <PhoneMeta data-phone="">
                            <ChainLogo chainId={registry.chainId} size={14} />
                            {chain}
                          </PhoneMeta>
                        </div>
                      </Name>
                    </td>
                    <td data-wide="">
                      <ChainChip chainId={registry.chainId} size="sm" />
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
                      {registry.kind === 'permanent' ? (
                        <span title="A Stake list is open to challenge at any time">
                          <Count />
                          <VisuallyHidden>
                            open to challenge at any time
                          </VisuallyHidden>
                        </span>
                      ) : (
                        <Count
                          value={
                            open
                              ? (open.get(
                                  `${registry.chainId}:${registry.address}`,
                                ) ?? 0)
                              : registry.pendingCount
                          }
                        />
                      )}
                    </td>
                    <td className="num" data-wide="">
                      <Count value={registry.disputeCount} />
                    </td>
                  </tr>
                )
              })}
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
          </Lists>
        </TableScroller>
      )}
    </section>
  )
}
