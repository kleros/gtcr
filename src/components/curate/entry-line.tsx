import React from 'react'
import styled from 'styled-components'
import { Link } from 'react-router-dom'
import type { EntryLine } from 'utils/entry-name'
import { NetworkName } from 'components/network-logo'
import { Avatar } from 'pages/browse/avatar'

/*
 * An entry in a row: its picture, its own name, then the network and the
 * address it is about and the list it is on. The name leads because it is what
 * a reader looks for; a row that opens with the list's name reads the same as
 * the ten around it. What follows on the right (a bounty, a time, a ruling)
 * is the caller's.
 *
 * Rows are hairlines on one surface, not cards: a queue is read down its
 * columns, and a card's edges only get in the way of that.
 */

export const EntryRows = styled.ul`
  margin: 0;
  padding: 0;
  list-style: none;

  > li + li {
    border-top: 1px solid var(--glass-border);
  }
`

/** The row, whole, as one link: `children` after the words are its columns. */
export const EntryRowLink = styled(Link)<{ $columns?: string }>`
  display: grid;
  grid-template-columns: 36px minmax(0, 1fr) ${({ $columns = 'auto' }) =>
      $columns};
  align-items: center;
  gap: 2px 12px;
  min-height: 60px;
  padding: 9px 16px;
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

  @media (max-width: 720px) {
    padding: 10px 14px;
  }
`

/** The entry's own logo, else its list's. */
export const EntryPicture = ({
  entry,
  logo,
  seed,
  size = 36,
}: {
  entry?: EntryLine
  /** The list's logo. */
  logo?: string | null
  /** The list's address, for the drawing a list without a logo gets. */
  seed: string
  size?: number
}) => (
  <Avatar uri={[entry?.picture, logo]} seed={seed} size={size} radius={10} />
)

const Words = styled.span`
  display: block;
  min-width: 0;
`

const Name = styled.span`
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  color: var(--color-text);
  font-size: 14px;
  line-height: 20px;
  font-weight: 500;

  > span:first-child {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  > [data-mono] {
    font-family: var(--font-mono);
    font-size: 13px;
  }
`

const Under = styled.span`
  display: block;
  overflow: hidden;
  color: var(--color-muted);
  font-size: 12px;
  line-height: 18px;
  text-overflow: ellipsis;
  white-space: nowrap;

  code {
    font-family: var(--font-mono);
  }
`

/* A small word beside the name, for what sets this row apart. */
export const RowTag = styled.span`
  flex: 0 0 auto;
  padding: 0 6px;
  border-radius: 5px;
  background: color-mix(in srgb, var(--color-text) 8%, transparent);
  color: var(--color-muted);
  font-size: 11px;
  line-height: 18px;
  font-weight: 500;
  white-space: nowrap;

  &[data-tone='primary'] {
    background: var(--color-primary-soft);
    color: var(--color-text);
  }
`

const LIST_BREAK = '(max-width: 520px)'

const ListPart = styled.span<{ $always: boolean }>`
  /* On a phone the address and its network take the line; the picture and the
     filter above already tell the list. */
  @media ${LIST_BREAK} {
    ${({ $always }) => ($always ? '' : 'display: none;')}
  }
`

export const EntryWords = ({
  entry,
  list,
  listAlways = false,
  tag,
}: {
  entry?: EntryLine
  /** The list's name, after the address; leave it out where it is obvious. */
  list?: string
  /** On a phone too: nothing else there tells the list. */
  listAlways?: boolean
  tag?: React.ReactNode
}) => {
  const name = entry?.name
  const address = entry?.address
  const at = address ?? name
  // No field of the entry could be read: its list names the row instead.
  const parts = [
    at?.network && (
      <NetworkName key="network" network={at.networkId} name={at.network} />
    ),
    address && <code key="address">{address.text}</code>,
  ].filter(Boolean)
  return (
    <Words title={entry?.fields?.join('\n')}>
      <Name>
        <span data-mono={name?.address && !name.list ? '' : undefined}>
          {name ? (name.list ?? name.text) : list}
        </span>
        {tag}
      </Name>
      <Under>
        {parts.map((part, index) => (
          <React.Fragment key={index}>
            {index > 0 && ' · '}
            {part}
          </React.Fragment>
        ))}
        {name && list && (
          <ListPart $always={listAlways || parts.length === 0}>
            {parts.length > 0 && ' · '}
            {list}
          </ListPart>
        )}
        {!name && 'This entry’s fields did not load'}
      </Under>
    </Words>
  )
}

/** The words' place while an entry's fields are being read. */
export const RowSkeleton = styled.span`
  display: block;
  width: min(220px, 70%);
  height: 12px;
  border-radius: 6px;
  background: var(--color-raised);
`
