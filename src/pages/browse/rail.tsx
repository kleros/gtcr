import React from 'react'
import styled from 'styled-components'
import { Link } from 'react-router-dom'
import ChainLogo from 'components/chain-logo'
import { EntryPicture } from 'components/curate/entry-line'
import { CurateIcon } from 'components/curate/icons'
import {
  SkeletonBlock,
  Surface,
  truncateMiddle,
} from 'components/curate/primitives'
import { VERIFIED_LABEL, VerifiedBadge } from 'components/curate/verified-badge'
import { countsAsVerifiedList } from 'components/curate/registry-shared-verified'
import { formatInt } from 'pages/dashboard/board-rows'
import type {
  DashboardActivity,
  DashboardRegistry,
} from 'pages/dashboard/types'
import { formatAbsolute, formatAgo } from 'utils/time'
import { ipfsImageUrl } from 'utils/ipfs-parse'
import { chainName, listOfListsHref, verificationHref } from './view'

/*
 * Beside the table: how a list gets its Kleros Verified seal, and the latest
 * requests on every list, which show at a glance that the lists are in use.
 * On a narrower screen the two follow the table, side by side, then one
 * under the other.
 */

const Rail = styled.aside`
  display: grid;
  align-content: start;
  gap: 16px;
  min-width: 0;
  /* Level with the search beside it. */
  margin-top: 16px;

  @media (max-width: 1100px) {
    margin-top: 0;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    align-items: start;
  }

  @media (max-width: 720px) {
    grid-template-columns: minmax(0, 1fr);
  }
`

const Panel = styled(Surface)`
  overflow: hidden;
`

const Title = styled.h2`
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  padding: 16px 16px 0;
  color: var(--color-text);
  font-family: var(--font-display);
  font-size: 18px;
  line-height: 24px;
  font-weight: 500;
  letter-spacing: -0.02em;
`

const Text = styled.p`
  margin: 4px 0 0;
  padding: 0 16px;
  color: var(--color-muted);
  font-size: 13px;
  line-height: 19px;
  text-wrap: pretty;
`

const Rows = styled.ul`
  margin: 12px 0 0;
  padding: 0;
  list-style: none;

  > li {
    border-top: 1px solid var(--glass-border);
  }
`

const Chain = styled.li`
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 48px;
  padding: 0 16px;
  font-size: 14px;
  line-height: 20px;

  a {
    text-decoration: none;
  }

  a:hover {
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  > a:first-of-type {
    color: var(--color-text);
    font-weight: 500;
  }

  small {
    color: var(--color-muted);
    font-size: 13px;
    font-variant-numeric: tabular-nums;
  }

  > a:last-child {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 32px;
    margin-left: auto;
    color: var(--color-primary);
    font-weight: 500;
  }
`

const Activity = styled(Link)`
  display: grid;
  grid-template-columns: 32px minmax(0, 1fr);
  align-items: center;
  gap: 12px;
  padding: 10px 16px;
  color: inherit;
  text-decoration: none;
  transition: background var(--motion);

  &:hover {
    background: var(--color-raised);
  }

  &:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: -2px;
  }

  strong,
  small {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  strong {
    color: var(--color-text);
    font-size: 14px;
    line-height: 20px;
    font-weight: 500;
  }

  small {
    color: var(--color-muted);
    font-size: 12px;
    line-height: 18px;
  }
`

const listKey = (chainId: number, address: string) =>
  `${chainId}:${address.toLowerCase()}`

export const BrowseRail = ({
  lists,
  complete,
  latest,
  verificationChains,
  loading,
  failed,
  now,
}: {
  /** Every list the page knows. */
  lists: DashboardRegistry[]
  /** Fills in a logo or a title the load left out. */
  complete: (registry: DashboardRegistry) => DashboardRegistry
  /** The latest requests in the page's scope, newest first. */
  latest: DashboardActivity[]
  /** The chains with a Kleros list of lists to submit to. */
  verificationChains: number[]
  loading: boolean
  failed: boolean
  now: number
}) => {
  const byKey = new Map(
    lists.map((list) => [listKey(list.chainId, list.address), list]),
  )
  return (
    <Rail aria-label="Verification and activity">
      <Panel as="section" $padding="none" aria-labelledby="browse-verify">
        <Title id="browse-verify">
          <VerifiedBadge size={18} decorative />
          Get {VERIFIED_LABEL}
        </Title>
        <Text>Submit your list to the Kleros list of lists on its chain.</Text>
        <Rows>
          {verificationChains.map((chainId) => {
            const submit = verificationHref(chainId)
            const list = listOfListsHref(chainId)
            if (!submit || !list) return null
            const name = chainName(chainId)
            const onChain = lists.filter((entry) => entry.chainId === chainId)
            // Counted only once every list's standing is known.
            const count =
              onChain.length > 0 &&
              onChain.every((entry) => entry.trustStatus !== 'unknown')
                ? onChain.filter(countsAsVerifiedList).length
                : undefined
            return (
              <Chain key={chainId}>
                <ChainLogo chainId={chainId} size={20} />
                <Link
                  to={list}
                  aria-label={`The Kleros list of lists on ${name}`}
                >
                  {name}
                </Link>
                {count !== undefined && (
                  <small>
                    {formatInt(count)} {count === 1 ? 'list' : 'lists'}
                  </small>
                )}
                <Link to={submit} aria-label={`Submit your list on ${name}`}>
                  Submit
                  <CurateIcon name="arrow" size={14} />
                </Link>
              </Chain>
            )
          })}
        </Rows>
      </Panel>

      <Panel as="section" $padding="none" aria-labelledby="browse-activity">
        <Title id="browse-activity">Latest requests</Title>
        {loading ? (
          <SkeletonBlock $height="266px" style={{ margin: 16 }} />
        ) : latest.length === 0 ? (
          <Text style={{ paddingBottom: 16 }}>
            {failed
              ? 'The latest requests did not load.'
              : 'No requests on these lists yet.'}
          </Text>
        ) : (
          <Rows>
            {latest.map((activity) => {
              const found = byKey.get(
                listKey(activity.chainId, activity.registryAddress),
              )
              const list = found && complete(found)
              const title =
                list?.title ||
                activity.registryTitle ||
                truncateMiddle(activity.registryAddress)
              const name = activity.entry?.name
              return (
                <li key={activity.id}>
                  <Activity to={activity.href}>
                    <EntryPicture
                      entry={activity.entry}
                      logo={ipfsImageUrl(list?.logoURI) ?? null}
                      seed={activity.registryAddress}
                      size={32}
                    />
                    <span style={{ minWidth: 0 }}>
                      <strong>{name ? (name.list ?? name.text) : title}</strong>
                      <small title={formatAbsolute(activity.timestamp)}>
                        {activity.status} {formatAgo(activity.timestamp, now)}
                        {name && ` · ${title}`}
                      </small>
                    </span>
                  </Activity>
                </li>
              )
            })}
          </Rows>
        )}
      </Panel>
    </Rail>
  )
}
