import React from 'react'
import styled from 'styled-components'
import { Link } from 'react-router-dom'
import { readerNames, readersOf } from 'config/list-readers'
import { isListOfLists } from 'config/list-of-lists'
import type { DashboardRegistry } from 'pages/dashboard/types'
import { Avatar as ListLogo } from 'pages/browse/avatar'
import { CurateIcon } from './icons'
import { Dialog } from './item-standard-dialog'

/*
 * "Submit an entry" before a list is chosen: most people arrive with
 * something to get listed, not with a list in mind. It offers the lists
 * where a submission is worth making (Kleros Verified, taking entries now)
 * and says what each holds and who reads it; the deposit, the rules and the
 * form are the submit page's.
 */

const DAY = 86_400
/** A list nobody has used for this long is left to Browse. */
const IN_USE = 180 * DAY

const Rows = styled.ul`
  margin: 0 -12px;
  padding: 0;
  list-style: none;
`

const Row = styled(Link)`
  display: grid;
  grid-template-columns: 40px minmax(0, 1fr) auto;
  align-items: center;
  gap: 14px;
  padding: 12px;
  border-radius: 12px;
  color: var(--color-muted);
  font-size: var(--fs-small);
  line-height: var(--lh-small);
  text-decoration: none;
  transition: background var(--motion);

  strong {
    display: block;
    color: var(--color-text);
    font-size: 15px;
    line-height: 22px;
    font-weight: 500;
  }

  span > span {
    display: -webkit-box;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 1;
  }

  small {
    display: block;
    color: var(--color-text);
    font-size: inherit;
  }

  > svg {
    color: var(--color-faint);
  }

  &:hover {
    background: var(--hover-fill);
  }

  &:hover > svg {
    color: var(--color-primary);
  }

  &:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: -2px;
  }
`

const Other = styled(Link)`
  color: var(--color-text);
  text-decoration: underline;
  text-decoration-color: var(--color-border-strong);
  text-underline-offset: 3px;
`

/**
 * The lists to offer, the busiest first. For one address, only those whose
 * entries are contracts, which are the ones other products read.
 */
export const listsToSubmitTo = (
  lists: DashboardRegistry[],
  now: number,
  aboutAddress = false,
): DashboardRegistry[] =>
  lists
    .filter(
      (list) =>
        list.trustStatus === 'verified' &&
        !isListOfLists(list.chainId, list.address) &&
        now - (list.lastActivityAt ?? 0) < IN_USE &&
        (!aboutAddress || readersOf(list.chainId, list.address).length > 0),
    )
    .sort((a, b) => b.itemCount - a.itemCount)

export const SubmitChooser = ({
  open,
  onClose,
  lists,
  now,
  richAddress,
  aboutAddress = !!richAddress,
}: {
  open: boolean
  onClose: () => void
  lists: DashboardRegistry[]
  now: number
  aboutAddress?: boolean
  /** "eip155:1:0x…": filled in as the entry's address, their first field. */
  richAddress?: string
}) => (
  <Dialog open={open} onClose={onClose} title="What do you want to list?">
    <Rows>
      {listsToSubmitTo(lists, now, aboutAddress).map((list) => {
        const readers = readersOf(list.chainId, list.address)
        return (
          <li key={list.id}>
            <Row
              to={`/tcr/${list.chainId}/${list.address}/submit${
                richAddress
                  ? `?${new URLSearchParams({ v0: richAddress }).toString()}`
                  : ''
              }`}
            >
              <ListLogo uri={list.logoURI} seed={list.address} size={40} />
              <span>
                <strong>{list.title}</strong>
                {list.description && <span>{list.description}</span>}
                {readers.length > 0 && (
                  <small>Read by {readerNames(readers)}</small>
                )}
              </span>
              <CurateIcon name="arrow" size={14} />
            </Row>
          </li>
        )
      })}
    </Rows>
    <p>
      Something else? <Other to="/browse">Browse every list</Other>
    </p>
  </Dialog>
)

export default SubmitChooser
