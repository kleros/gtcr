import React from 'react'
import styled from 'styled-components'
import { Link } from 'react-router-dom'
import {
  Label,
  SkeletonBlock,
  StatusDot,
  Surface,
  VisuallyHidden,
} from 'components/curate/primitives'
import { AnimatedNumber } from 'components/curate/motion/animated-number'
import { CurateIcon } from 'components/curate/icons'
import Tooltip from 'components/ui/Tooltip'
import { getNativeCurrency } from 'config/chains'
import {
  coinParts,
  formatInt,
  usdOf,
  type HappeningFigures,
} from './board-rows'
import { coinKey, priceSource, type UsdPrice } from './prices'
import { chainInfo, type BountyCoin, type scopedChallengeRecord } from './view'

/*
 * The page's figures, in one row under the title: how much the lists hold,
 * what can be challenged now, what is in court, and the money. Each has one
 * line under it that says what the figure means for the reader (how rarely
 * an entry is disputed, how often challengers win), so nothing needs a
 * section of its own to be understood.
 *
 * A figure is drawn only when it is whole. A chain that did not answer, a
 * read that stopped at its limit or a coin with no price leaves its figure
 * out ("—") or marks it as a lower bound ("+"), never a low number that
 * looks like the real one.
 */

type ChallengeRecord = ReturnType<typeof scopedChallengeRecord>

/** "$73.3K" */
export const compactUsd = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  notation: 'compact',
  maximumSignificantDigits: 3,
})

const nameList = new Intl.ListFormat('en-GB', { type: 'conjunction' })

const chainName = (chainId: number) =>
  chainInfo(chainId)?.name ?? `Chain ${chainId}`

/**
 * A share as a whole percent, rounded, taken from the two counts: their
 * ratio is not exact in binary.
 */
export const sharePercent = (part: number, whole: number): number =>
  Math.round((Math.min(Math.max(part, 0), whole) * 100) / whole)

/** Rulings a share needs under it: five of eight is a figure, not a finding. */
const READING_SAMPLE = 30

/* ---------- Money ---------- */

const paidOut = (coin: BountyCoin) =>
  coin.decimals !== undefined && coin.paid > 0

/**
 * The bounties won in dollars at today's prices; undefined when a coin has
 * no price or its token never answered, since a part is not the total.
 */
export const bountyTotal = (
  coins: BountyCoin[],
  prices?: Record<string, UsdPrice>,
): number | undefined => {
  if (coins.some((coin) => coin.decimals === undefined)) return undefined
  const paid = coins.filter(paidOut)
  if (paid.length === 0) return undefined
  let total = 0
  for (const coin of paid) {
    const usd = prices?.[coin.key]?.usd
    if (usd === undefined || coin.value === undefined) return undefined
    total += coin.value * usd
  }
  return total
}

/** "In ETH, xDAI and other ERC-20 tokens, on Ethereum and Gnosis." */
export const paidIn = (coins: BountyCoin[]): string => {
  const paid = coins.filter(paidOut)
  const names = [
    ...new Set(
      paid
        .filter((coin) => !coin.stake)
        .map((coin) => coin.symbol || 'the chain’s coin'),
    ),
  ]
  if (paid.some((coin) => coin.stake))
    names.push(names.length > 0 ? 'other ERC-20 tokens' : 'ERC-20 tokens')
  const chains = [...new Set(paid.map((coin) => chainName(coin.chainId)))]
  return `In ${nameList.format(names)}, on ${nameList.format(chains)}.`
}

/** The collateral behind the open requests: dollars, or the coins' amounts. */
export const openMoney = (
  deposits: Record<number, bigint>,
  prices?: Record<string, UsdPrice>,
): { text: string; tip: string } | undefined => {
  const coins = Object.entries(deposits)
    .filter(([, wei]) => wei > 0n)
    .map(([id, wei]) => {
      const chainId = Number(id)
      const price = prices?.[coinKey(chainId)]
      const { amount, symbol } = coinParts(wei, chainId)
      return {
        exact: `${amount} ${symbol} on ${chainName(chainId)}`,
        coin: `${amount} ${symbol}`,
        price,
        usd:
          price && usdOf(wei, getNativeCurrency(chainId).decimals, price.usd),
      }
    })
  if (coins.length === 0) return undefined
  const priced = coins.every((coin) => coin.usd !== undefined)
  return {
    text: priced
      ? compactUsd.format(coins.reduce((sum, coin) => sum + (coin.usd ?? 0), 0))
      : coins.map((coin) => coin.coin).join(' + '),
    tip: `${nameList.format(coins.map((coin) => coin.exact))}${
      priced
        ? `, at ${coins
            .map((coin) => priceSource(coin.price as UsdPrice))
            .join('; ')}`
        : ''
    }`,
  }
}

/* ---------- The strip ---------- */

const Strip = styled(Surface)`
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  margin-top: 36px;
  overflow: hidden;

  @media (max-width: 1080px) {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  @media (max-width: 560px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    margin-top: 28px;
  }
`

/* Hairlines between cells at any number of columns: each cell draws its left
   and top edge one pixel outside itself, and the strip clips the outer ones. */
const Cell = styled.div`
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  padding: 16px 18px 15px;
  box-shadow:
    -1px 0 0 0 var(--glass-border),
    0 -1px 0 0 var(--glass-border);
  transition: background var(--motion);

  &[data-link]:hover {
    background: var(--color-raised);
  }

  @media (max-width: 560px) {
    padding: 13px 14px 12px;
  }
`

/* The whole cell is the figure's link; its help icon stays above it. */
const Cover = styled(Link)`
  position: absolute;
  inset: 0;

  &:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: -2px;
  }
`

const Head = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 24px;
  white-space: nowrap;

  > .ui-tooltip-trigger {
    position: relative;
    z-index: 1;
  }

  /* The longest label takes a second line before it takes its neighbour's
     place. */
  @media (max-width: 380px) {
    white-space: normal;
  }
`

const Help = styled.span`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  margin: 0 -6px;
  border-radius: 6px;
  color: var(--color-faint);

  &:hover {
    color: var(--color-text);
  }

  &:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: -2px;
  }
`

const Value = styled.span`
  min-height: 34px;
  color: var(--color-text);
  font-family: var(--font-figure);
  font-size: 28px;
  line-height: 34px;
  font-weight: 500;
  letter-spacing: -0.03em;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;

  @media (max-width: 560px) {
    font-size: 24px;
    line-height: 30px;
    min-height: 30px;
  }
`

const Under = styled.span`
  min-height: 18px;
  color: var(--color-muted);
  font-size: 13px;
  line-height: 18px;
`

interface CellProps {
  label: string
  /** What the figure counts, behind the label's help icon. */
  help?: string
  /** The figure is of now, not of all time. */
  live?: boolean
  /** Undefined while it loads; null when it is not known. */
  value: React.ReactNode | undefined
  under?: React.ReactNode
  to?: string
  /** Where the link leads, for a screen reader. */
  toLabel?: string
}

const FigureCell = ({
  label,
  help,
  live,
  value,
  under,
  to,
  toLabel,
}: CellProps) => (
  <Cell data-link={to ? '' : undefined}>
    {to && (
      <Cover to={to}>
        <VisuallyHidden>{toLabel}</VisuallyHidden>
      </Cover>
    )}
    <Head>
      {live && <StatusDot $tone="window" aria-hidden />}
      <Label $tone="faint">{label}</Label>
      {help && (
        <Tooltip quiet title={help}>
          <Help tabIndex={0} role="img" aria-label={`${label}: ${help}`}>
            <CurateIcon name="help" size={13} />
          </Help>
        </Tooltip>
      )}
    </Head>
    {value === undefined ? (
      <>
        <SkeletonBlock $height="26px" $width="96px" style={{ marginTop: 4 }} />
        <SkeletonBlock $height="12px" $width="72%" style={{ marginTop: 7 }} />
      </>
    ) : (
      <>
        <Value>{value ?? '—'}</Value>
        <Under>{under}</Under>
      </>
    )}
  </Cell>
)

const plural = (count: number, one: string, many: string) =>
  `${formatInt(count)} ${count === 1 ? one : many}`

export const Figures = ({
  figures,
  unknown,
  record,
  prices,
  pricesSettled,
  transit,
  transitFailed,
  verifiedHref,
  reviewHref,
}: {
  /** Undefined while the load runs. */
  figures?: HappeningFigures & {
    entries: number
    entriesAllTime: number
    classicCapped: boolean
    registries: number
    verified: number
  }
  /** A chain's lists did not load: what is counted from them is not known. */
  unknown: boolean
  record?: ChallengeRecord
  prices?: Record<string, UsdPrice>
  /** False while the first price read is held for. */
  pricesSettled: boolean
  /** What has passed through Curate, in dollars, and the requests it covers. */
  transit?: { usd: number; requests: number }
  transitFailed: boolean
  /** Browse, on the Kleros Verified lists. */
  verifiedHref: string
  reviewHref: string
}) => {
  const count = (value: number | undefined, plus = '') =>
    !figures ? undefined : unknown || value === undefined ? null : (
      <>
        <AnimatedNumber value={value} />
        {plus}
      </>
    )

  /*
   * The share nobody has disputed, over every entry ever curated (the
   * retired Classic lists' included, whose disputes the record counts too).
   * Left out when either count is short: a missing dispute flatters it.
   */
  const entries =
    figures && !unknown && !figures.classicCapped
      ? figures.entriesAllTime
      : undefined
  const never =
    record && entries && !record.challengedPartial
      ? sharePercent(entries - Math.min(entries, record.challenged), entries)
      : undefined

  const openPlus = figures?.unchallengedCapped ? '+' : ''
  const known = !!figures?.windowsKnown
  const openCount = known ? figures?.inWindow : figures?.unchallenged
  const money =
    figures && known && pricesSettled
      ? openMoney(figures.inWindowDeposits, prices)
      : undefined

  const rulingsPlus = record?.capped ? '+' : ''
  const missing =
    record && record.missing.length > 0
      ? nameList.format(record.missing.map(chainName))
      : undefined
  const dollars =
    record && pricesSettled ? bountyTotal(record.coins, prices) : undefined
  const enough = !!record && record.listedRulings >= READING_SAMPLE

  return (
    <Strip as="section" $padding="none" aria-label="Kleros Curate in figures">
      <FigureCell
        label="Entries"
        help={
          never !== undefined && entries && record
            ? `Of the ${formatInt(entries)} entries ever curated, ${formatInt(record.challenged)} were disputed. Anyone could have challenged the rest for a bounty.`
            : undefined
        }
        value={count(figures?.entries)}
        under={
          never !== undefined ? `${never}% never disputed` : 'On every list'
        }
      />
      <FigureCell
        label="Lists"
        value={count(figures?.registries)}
        under={
          figures && !unknown
            ? `${formatInt(figures.verified)} Kleros Verified`
            : undefined
        }
        to={verifiedHref}
        toLabel="Browse the Kleros Verified lists"
      />
      <FigureCell
        label={known || !figures ? 'Open to challenge' : 'Unchallenged'}
        help={
          money
            ? `The deposits behind these requests go to whoever challenges them and wins: ${money.tip}.`
            : undefined
        }
        live
        value={count(openCount, openPlus)}
        under={
          money
            ? `${money.text}${openPlus} up for grabs`
            : known && openCount === 0
              ? 'None right now'
              : known
                ? 'In their challenge period'
                : 'Challenge periods not read'
        }
        to={reviewHref}
        toLabel="Review the entries open to challenge"
      />
      <FigureCell
        label="In court"
        help={
          enough && record
            ? `Jurors sided with the challenger in ${formatInt(record.listedWon)}${rulingsPlus} of ${formatInt(record.listedRulings)}${rulingsPlus} rulings.`
            : undefined
        }
        value={count(figures?.inCourt, figures?.inCourtCapped ? '+' : '')}
        under={
          enough && record
            ? `Challengers win ${sharePercent(record.listedWon, record.listedRulings)}%`
            : record && !missing
              ? `${plural(record.listedRulings, 'ruling', 'rulings')} so far`
              : undefined
        }
      />
      <FigureCell
        label="Bounties won"
        help={
          record && dollars !== undefined
            ? `${paidIn(record.coins)} At today’s prices.${missing ? ` ${missing} did not load.` : ''}`
            : undefined
        }
        value={
          !record || !pricesSettled ? undefined : dollars === undefined ? (
            missing ? null : (
              formatInt(record.won)
            )
          ) : (
            <>
              <AnimatedNumber
                value={dollars}
                format={(value) => compactUsd.format(value)}
              />
              {rulingsPlus || (missing ? '+' : '')}
            </>
          )
        }
        under={
          record && !missing
            ? `By ${plural(record.winners, 'challenger', 'challengers')}`
            : missing
              ? `${missing} did not load`
              : undefined
        }
      />
      <FigureCell
        label="Paid in, all time"
        help={
          transit
            ? 'Every deposit, challenge and appeal that has passed through Curate, at today’s prices.'
            : undefined
        }
        value={
          transitFailed ? null : transit === undefined ? undefined : (
            <AnimatedNumber
              value={transit.usd}
              format={(value) => compactUsd.format(value)}
            />
          )
        }
        under={
          transit
            ? `Over ${plural(transit.requests, 'request', 'requests')}`
            : 'Did not load'
        }
      />
    </Strip>
  )
}
