import React from 'react'
import styled from 'styled-components'
import { Link, useNavigate } from 'react-router-dom'
import ChainLogo from 'components/chain-logo'
import { Avatar as ListLogo } from 'pages/browse/avatar'
import { formatInt } from 'pages/dashboard/board-rows'
import type { DashboardRegistry } from 'pages/dashboard/types'
import { chainInfo, openToChallenge, registryHref } from 'pages/dashboard/view'
import { Table, VisuallyHidden } from './primitives'
import { KindTag } from './stake-tag'
import { VerifiedBadge } from './verified-badge'

/*
 * What the tables of lists share, on the dashboard and in Browse: a row per
 * list, its logo, name and seal in one cell, its counts in columns.
 *
 * A phone keeps the name, the entries and one count: the chain goes under
 * the name, and nothing hides behind a sideways scroll. `data-wide` marks
 * what a phone leaves out.
 */

export const ListsGrid = styled(Table)`
  tbody td {
    font-size: 14px;
  }

  td time {
    white-space: nowrap;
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

    th:first-child {
      padding: 0 4px 0 14px;
    }

    /* A name on several lines keeps clear of the row's edges. */
    td:first-child {
      padding: 11px 4px 11px 14px;
    }
  }
`

const Cell = styled.div<{ $size: number }>`
  display: grid;
  grid-template-columns: ${({ $size }) => $size}px minmax(0, 1fr);
  align-items: center;
  gap: 12px;

  @media (max-width: 359px) {
    gap: 9px;
  }
`

const Names = styled.div`
  min-width: 0;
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

  > a:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 2px;
    border-radius: 4px;
  }

  /* A phone has no room for a long name on one line: it takes two or three,
     with the seal after its last word. */
  @media (max-width: 720px) {
    display: block;
    line-height: 19px;

    > a {
      margin-right: 5px;
      overflow-wrap: anywhere;
      white-space: normal;
    }

    > a + * {
      vertical-align: -3px;
    }

    > a + * + * {
      margin-left: 6px;
    }
  }
`

const Under = styled.span`
  display: none;
  align-items: center;
  gap: 6px;
  min-width: 0;
  margin-top: 2px;
  color: var(--color-muted);
  font-size: 12px;
  line-height: 16px;

  @media (max-width: 720px) {
    display: flex;
  }
`

/** Nothing to count is a figure the eye passes over, not a column of zeros. */
export const Count = ({ value }: { value?: number }) =>
  value ? (
    <>{formatInt(value)}</>
  ) : (
    <span style={{ color: 'var(--color-faint)' }}>
      {value === undefined ? '—' : '0'}
    </span>
  )

/**
 * What can be challenged on a list. A Stake list has no count: its entries
 * always can.
 */
export const OpenCount = ({
  registry,
  value = openToChallenge(registry),
}: {
  registry: DashboardRegistry
  value?: number
}) =>
  registry.kind === 'permanent' ? (
    <span title="A Stake list is open to challenge at any time">
      <Count />
      <VisuallyHidden>open to challenge at any time</VisuallyHidden>
    </span>
  ) : (
    <Count value={value} />
  )

/**
 * A list's logo and name. The name is the row's link; `children` is a line
 * under it, and a phone puts the chain there, with `phone` after it.
 */
export const ListCell = ({
  registry,
  size = 34,
  phone,
  children,
}: {
  registry: DashboardRegistry
  size?: number
  /** What follows the chain under the name on a phone. */
  phone?: React.ReactNode
  children?: React.ReactNode
}) => (
  <Cell $size={size}>
    <ListLogo uri={registry.logoURI} seed={registry.address} size={size} />
    <Names>
      <NameLine>
        <Link to={registryHref(registry)} title={registry.title}>
          {registry.title}
        </Link>
        {registry.trustStatus === 'verified' && <VerifiedBadge size={16} />}
        <KindTag kind={registry.kind} />
      </NameLine>
      {children}
      <Under>
        <ChainLogo chainId={registry.chainId} size={14} />
        {chainInfo(registry.chainId)?.name}
        {phone && (
          <>
            <span aria-hidden>·</span>
            {phone}
          </>
        )}
      </Under>
    </Names>
  </Cell>
)

/**
 * A row that opens its list wherever it is pressed. A press on the name is
 * its link's alone, so Cmd or Ctrl+click opens a tab and nothing else.
 */
export const useRowLink = () => {
  const navigate = useNavigate()
  return (registry: DashboardRegistry) => {
    const href = registryHref(registry)
    return {
      'data-href': href,
      onClick: (event: React.MouseEvent) => {
        if ((event.target as HTMLElement).closest('a, button')) return
        navigate(href)
      },
    }
  }
}
