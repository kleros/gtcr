import React from 'react'
import styled from 'styled-components'
import { readersOf, rewardsNameOf, type ListReader } from 'config/list-readers'
import {
  REWARDS_PAGE,
  formatPnk,
  monthName,
  useCurateRewards,
} from 'pages/dashboard/rewards'
import { CurateIcon } from './icons'
import { VisuallyHidden } from './primitives'

/*
 * Why an entry on this list matters: who reads it outside Curate, and what
 * Kleros paid for entries on it last month. Both are facts with a source
 * behind them (config/list-readers.ts; the monthly files of
 * rewards.kleros.io), and a list with neither draws nothing.
 */

const Line = styled.p`
  display: flex;
  flex-wrap: wrap;
  gap: 2px 22px;
  margin: 0;
  color: var(--color-muted);
  font-size: var(--fs-small);
  line-height: 22px;

  a {
    color: var(--color-text);
    text-decoration: none;
  }

  a:hover {
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  a:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 2px;
    border-radius: 4px;
  }

  svg {
    margin-left: 5px;
    vertical-align: -1px;
    color: var(--color-faint);
  }
`

/** "Etherscan, Blockscout and MetaMask", each a link to where it says so. */
export const ReaderLinks = ({ readers }: { readers: ListReader[] }) => (
  <>
    {readers.map(({ name, use, source }, index) => (
      <React.Fragment key={name}>
        {index > 0 && (index === readers.length - 1 ? ' and ' : ', ')}
        <a
          href={source}
          target="_blank"
          rel="noopener noreferrer"
          title={`${name} ${use}`}
        >
          {name}
          <VisuallyHidden> (opens in a new tab)</VisuallyHidden>
        </a>
      </React.Fragment>
    ))}
  </>
)

export const ListUse = ({
  chainId,
  address,
}: {
  chainId?: number
  address: string
}) => {
  const readers = readersOf(chainId, address)
  const name = rewardsNameOf(chainId, address)
  const latest = useCurateRewards()?.latest
  const paid =
    name && latest?.chainId === chainId ? latest?.lists[name] : undefined
  if (readers.length === 0 && !paid) return null
  return (
    <Line>
      {readers.length > 0 && (
        <span>
          Read by <ReaderLinks readers={readers} />
        </span>
      )}
      {paid && latest && (
        <a
          href={REWARDS_PAGE}
          target="_blank"
          rel="noopener noreferrer"
          title="Paid by Kleros for accepted entries and removals on this list. The rewards page says what earns one."
        >
          {formatPnk(paid.total)} PNK in rewards for{' '}
          {monthName(latest.period).split(' ')[0]}
          <CurateIcon name="external" size={12} />
          <VisuallyHidden> (opens in a new tab)</VisuallyHidden>
        </a>
      )}
    </Line>
  )
}

export default ListUse
