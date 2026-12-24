import { css } from 'styled-components'
import { formatEther } from 'components/curate/item-standard-format'
import { getNativeCurrency } from 'config/chains'
import { formatUnits } from './view'

/*
 * What the dashboard's parts share: how its figures are grouped and rounded
 * (figures.tsx, board.tsx, lists-table.tsx), and what the board is told.
 */

const integer = new Intl.NumberFormat('en-US')
export const formatInt = (value: number) => integer.format(value)

/** "3,870" and "xDAI" apart, for a figure that leads with the amount. */
export const coinParts = (
  wei: bigint | string,
  chainId: number,
): { amount: string; symbol: string } => {
  const [whole, fraction] = formatEther(wei.toString()).split('.')
  return {
    amount: `${integer.format(BigInt(whole))}${fraction ? `.${fraction}` : ''}`,
    symbol: getNativeCurrency(chainId).symbol,
  }
}

/** "3,870 xDAI", "0.00005 ETH": full precision, grouped. */
export const formatCoin = (wei: bigint | string, chainId: number): string => {
  const { amount, symbol } = coinParts(wei, chainId)
  return `${amount} ${symbol}`
}

/**
 * A coin amount in dollars, from a price per whole coin (prices.ts). The
 * amount goes through the page's own unit conversion, so the dollar figure is
 * built from the same number the coin figure beside it shows.
 */
export const usdOf = (
  amount: bigint,
  decimals: number,
  usdPerCoin: number,
): number =>
  Number(formatUnits(amount, decimals, 6).replace(/,/g, '')) * usdPerCoin

export const moreStyles = css`
  align-self: flex-start;
  padding: 4px 0;
  border: 0;
  background: none;
  color: var(--color-primary);
  font-size: var(--fs-small);
  line-height: var(--lh-small);
  font-weight: 500;
  text-decoration: none;
  cursor: pointer;

  &:hover {
    text-decoration: underline;
  }

  &:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 2px;
    border-radius: 4px;
  }
`

/** The figures both boards read, in the page's chain scope. */
export interface HappeningFigures {
  /** Requests nobody challenged, still inside their window. */
  inWindow: number
  /** Requests nobody challenged, past their window (waiting to be executed). */
  pastWindow: number
  /** The in-window requests' deposits per chain, in wei. */
  inWindowDeposits: Record<number, bigint>
  /** False when some windows could not be read: no window claims then. */
  windowsKnown: boolean
  /** Every unresolved request with no challenge. */
  unchallenged: number
  /** The open-request read hit its cap: counts are lower bounds. */
  unchallengedCapped: boolean
  /** Disputes open right now (the hero's "In court now"). */
  inCourt: number
  /** The open-dispute read hit its limit: "In court" is a lower bound. */
  inCourtCapped: boolean
}

/** A list holding open requests, as its chip shows it. */
export interface OpenListChip {
  key: string
  title: string
  logo?: string | null
  count: number
  /** The deposits behind those requests, in the chain coin's wei. */
  deposits?: bigint
  href: string
}
