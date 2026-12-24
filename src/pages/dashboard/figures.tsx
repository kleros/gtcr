import React from 'react'
import { percentOf } from 'utils/percent'
import styled from 'styled-components'
import { Link } from 'react-router-dom'
import { SkeletonBlock, VisuallyHidden } from 'components/curate/primitives'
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
 * The page's figures, in the two places that ask for them: the money beside
 * the title (HeroFigures: what has passed through Curate, what challengers
 * have won, what they can win now), and what the lists hold over the chart
 * (HoldFigures). Each has one line under it that says what it means for the
 * reader, how rarely an entry is disputed or how often challengers win, so
 * nothing needs a section of its own to be understood.
 *
 * A figure is drawn only when it is whole. A chain that did not answer, a
 * read that stopped at its limit or a coin with no price leaves its figure
 * out ("—") or marks it as a lower bound ("+"), never a low number that
 * looks like the real one.
 */

type ChallengeRecord = ReturnType<typeof scopedChallengeRecord>

/** "$10,745", and "$94.50" under a hundred. */
const wholeUsd = (usd: number) =>
  usd.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: usd < 100 ? 2 : 0,
    maximumFractionDigits: usd < 100 ? 2 : 0,
  })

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

/**
 * The collateral behind the open requests: dollars, or the coins' amounts.
 * `text` is the hero's short figure, `exact` the board's to the dollar.
 */
export const openMoney = (
  deposits: Record<number, bigint>,
  prices?: Record<string, UsdPrice>,
): { text: string; exact: string; tip: string } | undefined => {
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
  const total = coins.reduce((sum, coin) => sum + (coin.usd ?? 0), 0)
  // Under half a cent the dollars say nothing, and the coins stand.
  const priced = total >= 0.005 && coins.every((coin) => coin.usd !== undefined)
  const amounts = coins.map((coin) => coin.coin).join(' + ')
  return {
    text: priced ? compactUsd.format(total) : amounts,
    exact: priced ? `≈${wholeUsd(total)}` : amounts,
    tip: `${nameList.format(coins.map((coin) => coin.exact))}${
      priced
        ? `, at ${coins
            .map((coin) => priceSource(coin.price as UsdPrice))
            .join('; ')}`
        : ''
    }`,
  }
}

/* ---------- One figure ---------- */

/*
 * A figure's label. When there is more to say than fits under the figure, the
 * label carries it as a tip, and a small question mark after the word says
 * so.
 */
const Term = styled.span<{ $lead?: boolean }>`
  color: ${({ $lead }) => ($lead ? 'var(--color-text)' : 'var(--color-muted)')};
  font-size: 13px;
  line-height: 18px;
  white-space: nowrap;

  &[tabindex] {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    border-radius: 3px;
    cursor: help;
  }

  > svg {
    flex: none;
    color: var(--color-faint);
    transition: color var(--motion);
  }

  &[tabindex]:hover,
  &[tabindex]:hover > svg {
    color: var(--color-text);
  }

  &:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 3px;
  }
`

const FigureLabel = ({
  label,
  help,
  lead,
}: {
  label: string
  help?: string
  /** In the text ink: its name leads and the line under it follows. */
  lead?: boolean
}) =>
  help ? (
    <Tooltip quiet title={help}>
      <Term
        $lead={lead}
        tabIndex={0}
        role="img"
        aria-label={`${label}: ${help}`}
      >
        {label}
        <CurateIcon name="help" size={12} />
      </Term>
    </Tooltip>
  ) : (
    <Term $lead={lead}>{label}</Term>
  )

const Value = styled.span`
  color: var(--color-text);
  font-family: var(--font-figure);
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
`

const Under = styled.span`
  min-height: 18px;
  color: var(--color-muted);
  font-size: 13px;
  line-height: 18px;
`

/* A duration stays on one line. */
const Together = styled.span`
  white-space: nowrap;
`

/** Undefined while it loads; null when it is not known. */
type Drawn = React.ReactNode | undefined

const plural = (count: number, one: string, many: string) =>
  `${formatInt(count)} ${count === 1 ? one : many}`

const Dollars = ({ value }: { value: number }) => (
  <AnimatedNumber value={value} format={(at) => compactUsd.format(at)} />
)

/* ---------- Beside the title ---------- */

/*
 * Three sums in the column on the right of the title, a hairline between
 * them: the words on the left and the sum at the right end, as in the rows of
 * "Top curators" under them, so the column holds both of the panel's edges.
 * Where the title takes the width they stand in one row, each sum under its
 * words, the hairlines upright between them; on a phone they are rows again.
 */
const Money = styled.section`
  display: grid;
  align-content: center;

  @media (max-width: 1000px) {
    grid-auto-flow: column;
    grid-auto-columns: minmax(0, 1fr);
    gap: 0 20px;
  }

  @media (max-width: 560px) {
    grid-auto-flow: row;
    border-top: 1px solid var(--color-border);
    border-bottom: 1px solid var(--color-border);
  }
`

const Sum = styled.div`
  /* Holds the link that covers the row (SumLink), its label's tip above it. */
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 1px 12px;
  min-width: 0;
  padding: 19px 0;

  > * {
    justify-self: start;
  }

  > :first-child {
    position: relative;
    z-index: 1;
    align-self: end;
  }

  > :last-child {
    align-self: start;
  }

  > :nth-child(2) {
    grid-row: 1 / 3;
    grid-column: 2;
    justify-self: end;
  }

  & + & {
    border-top: 1px solid var(--color-border);
  }

  @media (min-width: 561px) and (max-width: 1000px) {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 2px;
    padding: 0;

    > :first-child,
    > :last-child {
      align-self: auto;
    }

    & + & {
      padding-left: 20px;
      border-top: 0;
      border-left: 1px solid var(--color-border);
    }
  }

  @media (max-width: 560px) {
    gap: 0 16px;
    padding: 11px 0;
  }
`

const SumValue = styled(Value)`
  min-height: 44px;
  font-size: 38px;
  line-height: 44px;
  letter-spacing: -0.045em;

  /* Coins, when one of them has no price, are words more than a figure. */
  &[data-coins] {
    font-size: 22px;
    letter-spacing: -0.02em;
  }

  @media (max-width: 560px) {
    min-height: 32px;
    font-size: 26px;
    line-height: 32px;
    letter-spacing: -0.035em;

    &[data-coins] {
      font-size: 17px;
    }
  }
`

/*
 * The sum that can be won leads to the queue, from anywhere on its row. The
 * sums end on one edge, so the arrow leads its sum.
 */
const SumLink = styled(Link)`
  display: inline-flex;
  flex-direction: row-reverse;
  align-items: center;
  gap: 10px;
  color: inherit;
  text-decoration: none;

  &::after {
    content: '';
    position: absolute;
    inset: 0;
  }

  > svg {
    color: var(--color-primary);
    transition: transform var(--motion);
  }

  &:hover > svg {
    transform: translateX(3px);
  }

  &:focus-visible {
    outline: none;
  }

  &:focus-visible::after {
    outline: 2px solid var(--color-primary);
    outline-offset: 2px;
    border-radius: 6px;
  }

  @media (min-width: 561px) and (max-width: 1000px) {
    flex-direction: row;
  }
`

const SumFigure = ({
  label,
  help,
  value,
  under,
  coins,
  to,
  toLabel,
}: {
  label: string
  help?: string
  value: Drawn
  under?: React.ReactNode
  /** The value is coins, not dollars. */
  coins?: boolean
  to?: string
  /** Where the link leads, for a screen reader. */
  toLabel?: string
}) => {
  const drawn = (
    <SumValue data-coins={coins ? '' : undefined}>{value ?? '—'}</SumValue>
  )
  return (
    <Sum>
      <FigureLabel lead label={label} help={help} />
      {value === undefined ? (
        <SkeletonBlock
          $height="32px"
          $width="112px"
          style={{ margin: '6px 0', maxWidth: '100%' }}
        />
      ) : to ? (
        <SumLink to={to}>
          {drawn}
          <CurateIcon name="arrow" size={16} />
          <VisuallyHidden>, {toLabel}</VisuallyHidden>
        </SumLink>
      ) : (
        drawn
      )}
      <Under>{under}</Under>
    </Sum>
  )
}

export const HeroFigures = ({
  figures,
  record,
  prices,
  pricesSettled,
  transit,
  transitFailed,
  reviewHref,
}: {
  /** Undefined while the load runs. */
  figures?: HappeningFigures
  record?: ChallengeRecord
  prices?: Record<string, UsdPrice>
  /** False while the first price read is held for. */
  pricesSettled: boolean
  /** What has passed through Curate, in dollars, and the requests it covers. */
  transit?: { usd: number; requests: number }
  transitFailed: boolean
  reviewHref: string
}) => {
  const missing =
    record && record.missing.length > 0
      ? nameList.format(record.missing.map(chainName))
      : undefined
  const dollars =
    record && pricesSettled ? bountyTotal(record.coins, prices) : undefined
  const known = !!figures?.windowsKnown
  const money =
    figures && known && pricesSettled
      ? openMoney(figures.inWindowDeposits, prices)
      : undefined
  // Nothing to win, or not known whether there is: the sum is left out.
  const nothing = !!figures && (!known || (pricesSettled && !money))
  return (
    <Money aria-label="The money on Kleros Curate">
      <SumFigure
        label="Passed through Curate"
        help={
          transit
            ? 'Every deposit, challenge and appeal so far, at today’s prices.'
            : undefined
        }
        value={
          transitFailed ? null : transit && <Dollars value={transit.usd} />
        }
        under={
          transitFailed
            ? 'Did not load'
            : transit && `in ${plural(transit.requests, 'request', 'requests')}`
        }
      />
      <SumFigure
        label="Bounties won"
        help={
          record && dollars !== undefined
            ? `${paidIn(record.coins)} At today’s prices.${missing ? ` ${missing} did not load.` : ''}`
            : undefined
        }
        value={
          !record || !pricesSettled ? undefined : dollars !== undefined ? (
            <>
              <Dollars value={dollars} />
              {record.capped || missing ? '+' : ''}
            </>
          ) : missing ? null : (
            formatInt(record.won)
          )
        }
        under={
          missing
            ? `${missing} did not load`
            : record &&
              `by ${plural(record.winners, 'challenger', 'challengers')}`
        }
      />
      {!nothing && (
        <SumFigure
          label="Up for grabs now"
          help={
            money
              ? `The deposits behind the entries open to challenge: ${money.tip}.`
              : undefined
          }
          value={
            money && (
              <>
                {money.text}
                {figures?.unchallengedCapped ? '+' : ''}
              </>
            )
          }
          coins={money && !money.text.startsWith('$')}
          under="for spotting errors"
          to={reviewHref}
          toLabel="review the entries open to challenge"
        />
      )}
    </Money>
  )
}

/* ---------- Over the chart ---------- */

/*
 * The entries are the page's largest figure; what else the lists hold stands
 * beside it at the same foot, each a link where there is something to open.
 */
const Holds = styled.section`
  display: flex;
  align-items: flex-end;
  flex-wrap: wrap;
  gap: 20px 44px;

  @media (max-width: 1240px) {
    gap: 20px 28px;
  }

  /* No room for all four on one line: the entries take the first. */
  @media (max-width: 800px), (min-width: 901px) and (max-width: 1170px) {
    > [data-lead] {
      flex: 1 0 100%;
      margin: 0;
    }
  }

  @media (max-width: 560px) {
    display: grid;
    grid-template-columns: minmax(0, 9fr) minmax(0, 11fr) minmax(0, 10fr);
    align-items: start;
    gap: 18px 12px;
  }
`

const Hold = styled.div`
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  min-width: 0;

  &[data-lead] {
    margin-right: 12px;
  }

  /* The link covers the figure and a little air round it. */
  &[data-link]::before {
    content: '';
    position: absolute;
    inset: -8px -12px;
    border-radius: 10px;
    transition: background var(--motion);
  }

  &[data-link]:hover::before {
    background: var(--color-raised);
  }

  > * {
    position: relative;
  }

  @media (max-width: 560px) {
    &[data-lead] {
      grid-column: 1 / -1;
      margin: 0;
    }

    &:not([data-lead]) ${Term}, &:not([data-lead]) ${Under} {
      font-size: 12px;
      line-height: 16px;
      white-space: normal;
    }
  }
`

const Cover = styled(Link)`
  position: absolute !important;
  inset: -8px -12px;
  z-index: 1;
  border-radius: 10px;

  &:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: -2px;
  }
`

const HoldValue = styled(Value)`
  min-height: 32px;
  font-size: 24px;
  line-height: 32px;
  letter-spacing: -0.03em;

  [data-lead] > & {
    min-height: 72px;
    margin-bottom: 4px;
    font-size: 72px;
    line-height: 72px;
    letter-spacing: -0.055em;
  }

  @media (max-width: 1240px) {
    [data-lead] > & {
      min-height: 64px;
      font-size: 64px;
      line-height: 64px;
    }
  }

  @media (max-width: 560px) {
    [data-lead] > & {
      min-height: 54px;
      font-size: 54px;
      line-height: 54px;
    }
  }
`

const HoldFigure = ({
  label,
  help,
  value,
  under,
  lead,
  to,
  toLabel,
}: {
  label: string
  help?: string
  value: Drawn
  under?: React.ReactNode
  /** The page's largest figure. */
  lead?: boolean
  to?: string
  /** Where the link leads, for a screen reader. */
  toLabel?: string
}) => (
  <Hold data-lead={lead ? '' : undefined} data-link={to ? '' : undefined}>
    {to && (
      <Cover to={to}>
        <VisuallyHidden>{toLabel}</VisuallyHidden>
      </Cover>
    )}
    <FigureLabel label={label} help={help} />
    {value === undefined ? (
      <SkeletonBlock
        $height={lead ? '52px' : '22px'}
        $width={lead ? '220px' : '64px'}
        style={{ margin: lead ? '8px 0' : '5px 0' }}
      />
    ) : (
      <HoldValue>{value ?? '—'}</HoldValue>
    )}
    <Under>{under}</Under>
  </Hold>
)

export const HoldFigures = ({
  figures,
  unknown,
  record,
  closesIn,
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
  /** The time left on the open request that closes first: "3h 54m". */
  closesIn?: string
  /** Browse, on the Kleros Verified lists. */
  verifiedHref: string
  reviewHref: string
}) => {
  const count = (value: number | undefined, plus = ''): Drawn =>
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
      ? percentOf(entries - Math.min(entries, record.challenged), entries)
      : undefined

  const known = !!figures?.windowsKnown
  const open = known ? figures?.inWindow : figures?.unchallenged
  const rulingsPlus = record?.capped ? '+' : ''
  const enough = !!record && record.listedRulings >= READING_SAMPLE

  return (
    <Holds aria-label="What the lists hold">
      <HoldFigure
        lead
        label="Entries"
        help={
          never !== undefined && entries && record
            ? `${formatInt(record.challenged)} requests were disputed, over ${formatInt(entries)} entries ever curated. Anyone could have challenged the rest for a bounty.`
            : undefined
        }
        value={count(figures?.entries)}
        under={never !== undefined ? `${never}% never disputed` : undefined}
      />
      <HoldFigure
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
      <HoldFigure
        label={known || !figures ? 'Open to challenge' : 'Unchallenged'}
        value={count(open, figures?.unchallengedCapped ? '+' : '')}
        under={
          !figures
            ? undefined
            : !known
              ? 'Challenge periods not read'
              : open === 0
                ? 'None right now'
                : closesIn && (
                    <>
                      Next closes in <Together>{closesIn}</Together>
                    </>
                  )
        }
        to={reviewHref}
        toLabel="Review the entries open to challenge"
      />
      <HoldFigure
        label="In court"
        help={
          enough && record
            ? `Jurors sided with the challenger in ${formatInt(record.listedWon)}${rulingsPlus} of ${formatInt(record.listedRulings)}${rulingsPlus} rulings.`
            : undefined
        }
        value={count(figures?.inCourt, figures?.inCourtCapped ? '+' : '')}
        under={
          enough && record
            ? `Challengers win ${percentOf(record.listedWon, record.listedRulings)}%`
            : record && record.missing.length === 0
              ? `${plural(record.listedRulings, 'ruling', 'rulings')} so far`
              : undefined
        }
      />
    </Holds>
  )
}
