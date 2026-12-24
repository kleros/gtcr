import React, { useMemo, useState } from 'react'
import styled from 'styled-components'
import { Link } from 'react-router-dom'
import { NetworkName } from 'components/network-logo'
import { Button, Small, StatusDot, Surface } from 'components/curate/primitives'
import { SubmitChooser } from 'components/curate/submit-chooser'
import type { RelatedEntry } from 'hooks/use-entry-checks'
import { Avatar } from 'pages/browse/avatar'
import { moreStyles } from 'pages/dashboard/board-rows'
import type { DashboardRegistry } from 'pages/dashboard/types'

/*
 * What the lists say about an address: every entry on a Standard list that
 * names it, with its list and its status. A contract has no actions of its
 * own to show, so this is its page; for a curator who is also on a list it
 * stands above their record. An address no list names gets the way to put
 * it on one.
 */

/** Entries read: a contract many sites use has hundreds of domains. */
export const LISTED_LIMIT = 500
/** Entries shown per list before "Show all". */
const SHOWN = 5

const Head = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
  padding: 18px 16px 14px;
  border-bottom: 1px solid var(--glass-border);

  h2 {
    margin: 0;
    color: var(--color-text);
    font-family: var(--font-display);
    font-size: 20px;
    line-height: 26px;
    font-weight: 500;
    letter-spacing: -0.02em;
  }
`

const Group = styled.section`
  padding: 14px 16px 8px;

  & + & {
    border-top: 1px solid var(--glass-border);
  }

  > h3 {
    display: flex;
    align-items: center;
    gap: 12px;
    margin: 0 0 4px;
    color: var(--color-text);
    font-size: 14px;
    line-height: 20px;
    font-weight: 500;
  }

  > h3 a {
    min-width: 0;
    color: inherit;
    text-decoration: none;
  }

  > h3 a:hover {
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  > ul {
    margin: 0;
    padding: 0 0 0 44px;
    list-style: none;
  }

  @media (max-width: 720px) {
    > ul {
      padding-left: 0;
    }
  }
`

const Entry = styled(Link)`
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 200px) 148px;
  align-items: center;
  gap: 0 16px;
  min-height: 40px;
  margin: 0 -10px;
  padding: 0 10px;
  border-radius: 8px;
  color: var(--color-muted);
  font-size: 13px;
  line-height: 18px;
  text-decoration: none;

  > strong {
    overflow: hidden;
    color: var(--color-text);
    font-size: 14px;
    line-height: 20px;
    font-weight: 400;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &:hover {
    background: var(--hover-fill);
  }

  &:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: -2px;
  }

  @media (max-width: 720px) {
    grid-template-columns: minmax(0, 1fr) auto;
    padding-block: 6px;

    > strong {
      grid-column: 1 / -1;
    }
  }
`

const State = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--color-text);
  font-size: 13px;
  line-height: 18px;
  white-space: nowrap;
`

const Fold = styled.button`
  ${moreStyles}
  margin-left: 44px;

  @media (max-width: 720px) {
    margin-left: 0;
  }
`

const More = styled.div`
  padding: 10px 16px 12px;
  border-top: 1px solid var(--glass-border);
`

const None = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 16px;
  padding: 22px 16px 24px;
  color: var(--color-muted);
  font-size: var(--fs-body);
  line-height: var(--lh-body);

  p {
    margin: 0;
    max-width: 64ch;
  }
`

/** In force first, then what is being decided, then what was turned down. */
const ORDER: Record<string, number> = {
  registered: 0,
  contested: 1,
  window: 2,
  off: 3,
}

export interface ListedGroup {
  key: string
  chainId: number
  registry: string
  title: string
  href: string
  entries: RelatedEntry[]
}

/**
 * The entries by list, the list with the fewest first: a name tag or a token
 * says what the contract is, and the many sites that use it come after.
 */
export const groupByList = (
  entries: RelatedEntry[],
  address: string,
): ListedGroup[] => {
  const groups = new Map<string, ListedGroup>()
  for (const entry of entries) {
    const key = `${entry.chainId}:${entry.registry}`
    const group = groups.get(key) ?? {
      key,
      chainId: entry.chainId,
      registry: entry.registry,
      title: entry.list || 'List',
      href: `/tcr/${entry.chainId}/${entry.registry}?q=${address}`,
      entries: [],
    }
    group.entries.push(entry)
    groups.set(key, group)
  }
  for (const group of groups.values())
    group.entries.sort(
      (a, b) => (ORDER[a.status.tone] ?? 4) - (ORDER[b.status.tone] ?? 4),
    )
  return [...groups.values()].sort(
    (a, b) => a.entries.length - b.entries.length,
  )
}

/** The one network the entries name, for a new entry's address. */
export const richAddressOf = (
  address: string,
  entries: RelatedEntry[],
): string | undefined => {
  const networks = new Set(entries.map(({ name }) => name.networkId))
  const [network] = networks
  return networks.size === 1 && network ? `${network}:${address}` : undefined
}

export const ListedAs = ({
  address,
  entries,
  lists,
  featured,
  now,
}: {
  /** Checksummed. */
  address: string
  entries: RelatedEntry[]
  /** Every list, for its logo and for where else the address could go. */
  lists: DashboardRegistry[]
  /** The page has no record to show: this is what it is about. */
  featured: boolean
  now: number
}) => {
  const [open, setOpen] = useState<string[]>([])
  const [choosing, setChoosing] = useState(false)
  const groups = useMemo(
    () => groupByList(entries, address),
    [entries, address],
  )
  const logos = useMemo(
    () =>
      new Map(
        lists.map((list) => [`${list.chainId}:${list.address}`, list.logoURI]),
      ),
    [lists],
  )
  const registered = entries.filter(
    ({ status }) => status.tone === 'registered',
  ).length

  return (
    <Surface as="section" $padding="none" $featured={featured}>
      <Head>
        <h2>On the lists</h2>
        {entries.length > 0 && (
          <Small $muted>
            {registered} registered of {entries.length}
            {entries.length >= LISTED_LIMIT && '+'}{' '}
            {entries.length === 1 ? 'entry' : 'entries'}
          </Small>
        )}
      </Head>
      {entries.length === 0 ? (
        <None>
          <p>
            No entry on a Standard list names this address. If it is a contract
            you know, put it on one: explorers and wallets read these lists.
          </p>
          <Button
            type="button"
            $variant="secondary"
            onClick={() => setChoosing(true)}
          >
            Submit it to a list
          </Button>
        </None>
      ) : (
        <>
          {groups.map((group) => {
            const all = open.includes(group.key)
            const shown = all ? group.entries : group.entries.slice(0, SHOWN)
            return (
              <Group key={group.key}>
                <h3>
                  <Avatar
                    uri={logos.get(group.key)}
                    seed={group.registry}
                    size={32}
                    radius={9}
                  />
                  <Link to={group.href}>{group.title}</Link>
                </h3>
                <ul>
                  {shown.map((entry) => (
                    <li key={entry.key}>
                      <Entry to={entry.href}>
                        <strong>{entry.name.text}</strong>
                        <span>
                          {entry.name.network && (
                            <NetworkName
                              network={entry.name.networkId}
                              name={entry.name.network}
                            />
                          )}
                        </span>
                        <State>
                          <StatusDot $tone={entry.status.tone} aria-hidden />
                          {entry.status.label}
                        </State>
                      </Entry>
                    </li>
                  ))}
                </ul>
                {group.entries.length > SHOWN && (
                  <Fold
                    type="button"
                    aria-expanded={all}
                    onClick={() =>
                      setOpen((keys) =>
                        all
                          ? keys.filter((key) => key !== group.key)
                          : [...keys, group.key],
                      )
                    }
                  >
                    {all ? 'Show fewer' : `Show all ${group.entries.length}`}
                  </Fold>
                )}
              </Group>
            )
          })}
          <More>
            <Fold type="button" onClick={() => setChoosing(true)}>
              Submit it to another list
            </Fold>
          </More>
        </>
      )}
      <SubmitChooser
        open={choosing}
        onClose={() => setChoosing(false)}
        lists={lists}
        now={now}
        aboutAddress
        richAddress={richAddressOf(address, entries)}
      />
    </Surface>
  )
}

export default ListedAs
