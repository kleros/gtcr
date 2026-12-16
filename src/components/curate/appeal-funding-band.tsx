import React from 'react'
import styled from 'styled-components'
import type { BigNumber } from 'ethers'
import { formatAbsolute, formatDuration } from 'utils/time'
import { Button, Chip, Label, Small, Stack } from './primitives'
import { LaneBar, type LaneRun } from './lane-bar'
import { sideHue } from './dispute-jury'
import { sharePercent, type FundingSide } from './appeal-funding-sides'

/*
 * Appeal funding, as a band of the live case panel, between its periods and
 * its jury (the appeal funding review's option B, greenlit 2026-12-03). It
 * used to be a card in the rail beside the history, about 670px below the
 * hero's Contribute fees at 1440 and after the whole history on phones, so
 * the money being raised sat far from the button that raises it. Now the
 * case holds it: each side's share of its appeal fee, how long it has, what
 * its backers can win, and a button that opens the funding dialog on that
 * side. The hero's Contribute fees stays the page's first thing to do; the
 * band starts below the fold at 1440x900.
 *
 * Each side is drawn the way the jury tally under it draws that side: the
 * requester's in the first chart hue, on the left, the challenger's in the
 * second, on the right, each on the app's one bar (LaneBar). The fee raised
 * is lit; what is still to raise is the launch page's dashed capsule, the
 * base's word for "only if someone acts". The page tells the parties' story
 * here, so a side is named, never quoted in the court's words, and the
 * chip says where the current ruling leaves it.
 */

/* A band like the period band above it: space and a hairline set it off
   (DisputeCasePanel draws the hairline), never a panel in the panel. */
const Band = styled.section`
  display: flex;
  flex-direction: column;
  gap: 14px;
`

/* Side by side, the requester's first, as the tally reads; stacked where
   the period band stacks too, so a side's line is never squeezed. */
const Sides = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 24px 48px;

  @media (max-width: 900px) {
    grid-template-columns: minmax(0, 1fr);
    gap: 28px;
  }
`

const SideHead = styled.div`
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
`

const Name = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  color: var(--color-text);
  font-size: var(--fs-body);
  line-height: var(--lh-body);
  font-weight: 500;
`

const Share = styled.span`
  color: var(--color-text);
  font-family: var(--font-figure);
  font-size: 26px;
  line-height: 1;
  font-weight: 500;
  letter-spacing: -0.03em;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
`

/* What backers can win, then the side's own button at the line's end; on a
   narrow column the button drops under it. */
const Foot = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
  margin-top: 4px;
`

/** "Submitter" from "submitter". */
const title = (name: string) => name.charAt(0).toUpperCase() + name.slice(1)

/** How the page writes an amount of the coin the appeal is funded in. */
export interface FundingFormat {
  /** A figure alone, as in "64.8 of …". */
  figure: (value: BigNumber) => string
  /** A figure with its coin: "151.2 xDAI". */
  amount: (value: BigNumber) => string
}

const SideColumn = ({
  side,
  format,
  now,
  onFund,
}: {
  side: FundingSide
  format: FundingFormat
  now: number
  onFund: (party: number) => void
}) => {
  const hue = sideHue(side.party)
  const percent = sharePercent(side)
  // The fee raised, lit; the rest still to raise, dashed. A side with
  // nothing in yet is all dashed, and a funded one all lit.
  const runs: LaneRun[] = [
    { key: 'raised', weight: side.share, hue },
    { key: 'needed', weight: 1 - side.share, hue, dashed: true },
  ]
  // Whether the side can still be funded follows the chain's clock (open);
  // the countdown is the device's, in step with every countdown on the page.
  // The two can be seconds apart, so a side still open shows no countdown
  // once the device's has run out, and one the chain has closed says so.
  const left = !side.open
    ? 'time is up'
    : side.deadline > now
      ? `${formatDuration(side.deadline - now)} left`
      : undefined
  return (
    <Stack
      $gap={8}
      role="group"
      aria-label={`${title(side.name)}: ${percent}% of its appeal fee raised`}
    >
      <SideHead>
        <Name>
          {title(side.name)}
          {side.role && <Chip>{side.role}</Chip>}
        </Name>
        <Share>{percent}%</Share>
      </SideHead>
      <LaneBar runs={runs} armed delay={120} speed={900} />
      <Small $muted>
        {side.funded
          ? `Fully funded · ${format.amount(side.required)}`
          : `${format.figure(side.paid)} of ${format.amount(side.required)} raised · funds by ${formatAbsolute(side.deadline)}${left ? ` · ${left}` : ''}`}
      </Small>
      {side.open && (
        <Foot>
          <Small $faint>
            Backers can win up to {format.amount(side.reward)}
          </Small>
          <Button
            type="button"
            $variant="secondary"
            $size="sm"
            onClick={() => onFund(side.party)}
          >
            Fund the {side.name}
          </Button>
        </Foot>
      )}
    </Stack>
  )
}

/**
 * The case panel's appeal funding band. `onFund` opens the funding dialog
 * on the party it is given, the one fundAppeal will fund.
 */
export const AppealFundingBand = ({
  sides,
  format,
  now,
  onFund,
}: {
  sides: FundingSide[]
  format: FundingFormat
  /** Unix seconds by the device's clock, for the countdowns. */
  now: number
  onFund: (party: number) => void
}) => (
  <Band aria-label="Appeal funding">
    <Stack $gap={4}>
      <Label $tone="faint">Appeal funding</Label>
      <Small $muted>
        A new round starts only if both sides are fully funded. If only one is,
        it wins; if neither is, the ruling stands.
      </Small>
    </Stack>
    <Sides>
      {sides.map((side) => (
        <SideColumn
          key={side.party}
          side={side}
          format={format}
          now={now}
          onFund={onFund}
        />
      ))}
    </Sides>
  </Band>
)

export default AppealFundingBand
