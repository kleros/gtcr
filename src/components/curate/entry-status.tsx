import React from 'react'
import styled from 'styled-components'
import type { BigNumber } from 'ethers'
import { StatusDot, type StatusTone } from './primitives'
import { formatAbsolute, formatDate, formatDuration } from 'utils/time'
import {
  STATUS_CODE as STANDARD_STATUS,
  SUBGRAPH_RULING,
  itemToStatusCode as standardStatusCode,
} from 'utils/item-status'
import {
  STATUS_CODE as STAKE_STATUS,
  itemToStatusCode as stakeStatusCode,
} from 'utils/permanent-item-status'

/*
 * Entry status: a dot in the status role, a plain label, and the time left
 * ("2d 4h to challenge") wherever the entry appears. While a challenge period
 * runs the dot is a small ring that empties with it, so the rows about to
 * close are seen before their countdowns are read. The exact close is in the
 * hover text and in the label a screen reader gets.
 */

export interface EntryStatusView {
  code?: number
  tone: StatusTone
  label: string
  /** Unix seconds the period up to `deadline` began, to draw what is left. */
  windowStart?: number
  /** Unix seconds; rendered as "2d 4h to challenge" and ticking. */
  deadline?: number
  /**
   * Unix seconds the whole window closes, when that is after `deadline` (an
   * appeal period whose loser's half ends first). Defaults to `deadline`.
   */
  windowEnd?: number
  /**
   * Names the deadline in the hover text, as a full sentence ("The loser can fund until"); defaults to "Closes".
   */
  deadlineName?: string
  /**
   * Follows the countdown, short enough for the status column: "to
   * challenge", "loser funds", "left".
   */
  deadlineVerb?: string
  /** Shown when there is no deadline, or once it has passed. */
  detail?: string
  /** Shown once the deadline has passed instead of `detail`. */
  passedDetail?: string
  /**
   * Unix seconds a settled status began, where the page knows it: its day is
   * shown when there is no deadline and nothing else to say.
   */
  since?: number
}

const toNum = (value: unknown): number => {
  if (value === undefined || value === null) return 0
  if (typeof value === 'object' && 'toNumber' in (value as object))
    return (value as BigNumber).toNumber()
  const n = Number(value)
  return Number.isFinite(n) ? n : 0
}

interface AppealRound {
  appealPeriodStart?: string
  appealPeriodEnd?: string
  ruling?: string
  rulingTime?: string
  hasPaidRequester?: boolean
  hasPaidChallenger?: boolean
}

/**
 * An open appeal. With a decisive ruling the loser funds in the first half
 * and the winner until the end; with no ruling (the jurors refused to
 * arbitrate) there is no loser and either side funds until the end.
 */
const appealOpen = (
  code: number,
  ts: number,
  round: AppealRound | undefined,
): EntryStatusView => {
  const start = toNum(round?.appealPeriodStart)
  const end = toNum(round?.appealPeriodEnd)
  // Where the contracts' integer division puts it (utils/item-status.ts).
  const half = start + Math.floor((end - start) / 2)
  if (round?.ruling === SUBGRAPH_RULING.NONE)
    return {
      code,
      tone: 'contested',
      label: 'Appeal open',
      deadline: end,
      deadlineName: 'No ruling: either side can fund until',
      deadlineVerb: 'either side funds',
      passedDetail: 'appeal closing',
    }
  // The loser can be fully funded before its half is over: from then on the
  // clock that runs is the winner's, until the end.
  const loserPaid =
    round?.ruling === SUBGRAPH_RULING.ACCEPT
      ? round?.hasPaidChallenger
      : round?.hasPaidRequester
  if (ts < half && loserPaid) return winnerFunding(code, round)
  if (ts < half)
    return {
      code,
      tone: 'contested',
      label: 'Appeal open',
      deadline: half,
      windowEnd: end,
      deadlineName: 'The loser can fund until',
      deadlineVerb: 'loser funds',
      passedDetail: 'loser’s half over',
    }
  return {
    code,
    tone: 'contested',
    label: 'Appeal open',
    deadline: end,
    deadlineVerb: 'to fund',
    passedDetail: 'appeal closing',
  }
}

/** The winner funds after the loser did, until the period ends. */
const winnerFunding = (
  code: number,
  round: AppealRound | undefined,
): EntryStatusView => ({
  code,
  tone: 'contested',
  label: 'Appeal · winner funding',
  deadline: toNum(round?.appealPeriodEnd),
  deadlineVerb: 'left',
  passedDetail: 'appeal closing',
})

/** Standard Curate (utils/item-status.ts). */
export const standardEntryStatus = (
  item: SubgraphItem | undefined,
  timestamp: BigNumber | null | undefined,
  challengePeriodDuration: BigNumber | null | undefined,
): EntryStatusView | undefined => {
  if (!item || !timestamp || !challengePeriodDuration) return undefined
  const code = standardStatusCode(item, timestamp, challengePeriodDuration)
  if (code === undefined) return undefined
  const request = item.requests?.[0] as
    | { submissionTime?: string; rounds?: AppealRound[] }
    | undefined
  const round = request?.rounds?.[0]
  const submissionTime = toNum(request?.submissionTime)
  const windowEnd = submissionTime + challengePeriodDuration.toNumber()

  switch (code) {
    case STANDARD_STATUS.REGISTERED:
      return { code, tone: 'registered', label: 'Registered' }
    case STANDARD_STATUS.SUBMITTED:
      return {
        code,
        tone: 'window',
        label: 'Submitted',
        windowStart: submissionTime,
        deadline: windowEnd,
        deadlineVerb: 'to challenge',
        passedDetail: 'window closed',
      }
    case STANDARD_STATUS.REMOVAL_REQUESTED:
      return {
        code,
        tone: 'window',
        label: 'Removal requested',
        windowStart: submissionTime,
        deadline: windowEnd,
        deadlineVerb: 'to challenge',
        passedDetail: 'window closed',
      }
    case STANDARD_STATUS.PENDING_SUBMISSION:
      return {
        code,
        tone: 'neutral',
        label: 'Ready to execute',
        detail: 'unchallenged submission',
      }
    case STANDARD_STATUS.PENDING_REMOVAL:
      return {
        code,
        tone: 'neutral',
        label: 'Ready to execute',
        detail: 'unchallenged removal',
      }
    case STANDARD_STATUS.CHALLENGED:
      return {
        code,
        tone: 'contested',
        label: 'Challenged',
        detail: 'in court',
      }
    case STANDARD_STATUS.CROWDFUNDING:
      return appealOpen(code, timestamp.toNumber(), round)
    case STANDARD_STATUS.CROWDFUNDING_WINNER:
      return winnerFunding(code, round)
    // The loser's half can end with nothing funded (WAITING_ENFORCEMENT: the
    // ruling stands) before the period ends (WAITING_ARBITRATOR: it is final).
    case STANDARD_STATUS.WAITING_ARBITRATOR:
      return {
        code,
        tone: 'contested',
        label: 'Ruling final',
        detail: 'awaiting enforcement',
      }
    case STANDARD_STATUS.WAITING_ENFORCEMENT:
      return {
        code,
        tone: 'contested',
        label: 'Ruling stands',
        detail: 'loser did not fund',
      }
    case STANDARD_STATUS.REJECTED:
      return { code, tone: 'off', label: 'Rejected' }
    case STANDARD_STATUS.REMOVED:
      return { code, tone: 'off', label: 'Removed' }
    default:
      return undefined
  }
}

/** Stake Curate (utils/permanent-item-status.ts). */
export const stakeEntryStatus = (
  item: SubgraphItem | undefined,
  timestamp: BigNumber | null | undefined,
  registry: SubgraphRegistry | undefined,
): EntryStatusView | undefined => {
  if (!item || !timestamp || !registry) return undefined
  const code = stakeStatusCode(item, timestamp, registry)
  if (code === undefined) return undefined
  const ts = timestamp.toNumber()
  const includedAt = toNum(item.includedAt)
  const period =
    item.status === 'Reincluded'
      ? toNum(registry.reinclusionPeriod)
      : toNum(registry.submissionPeriod)
  const withdrawingAt = toNum(item.withdrawingTimestamp)
  const withdrawing =
    withdrawingAt > 0 && code !== STAKE_STATUS.PENDING_WITHDRAWAL
      ? ` · withdrawing`
      : ''
  const round = (
    item.challenges as { rounds: AppealRound[] }[] | undefined
  )?.[0]?.rounds?.[0]
  const appealEnd = toNum(round?.appealPeriodEnd)
  const ruled = !!round?.rulingTime && round.rulingTime !== '0'
  const appealRunning = ruled && ts < appealEnd
  // permanent-item-status splits the period at its half even when the jurors
  // refused to rule; with no ruling either side funds until the end.
  const noRulingAppeal =
    appealRunning &&
    round?.ruling === SUBGRAPH_RULING.NONE &&
    (code === STAKE_STATUS.CROWDFUNDING ||
      code === STAKE_STATUS.CROWDFUNDING_WINNER ||
      code === STAKE_STATUS.WAITING_ARBITRATOR)
  if (noRulingAppeal) return appealOpen(STAKE_STATUS.CROWDFUNDING, ts, round)

  switch (code) {
    case STAKE_STATUS.ACCEPTED:
      return { code, tone: 'registered', label: `Accepted${withdrawing}` }
    case STAKE_STATUS.PENDING:
      return {
        code,
        tone: 'window',
        label: `Pending${withdrawing}`,
        windowStart: includedAt,
        deadline: includedAt + period,
        deadlineVerb: 'until accepted',
        passedDetail: 'accepted',
      }
    case STAKE_STATUS.DISPUTED:
      return {
        code,
        tone: 'contested',
        label: 'Disputed',
        detail: 'in court',
      }
    case STAKE_STATUS.CROWDFUNDING:
      return appealOpen(code, ts, round)
    case STAKE_STATUS.CROWDFUNDING_WINNER:
      return winnerFunding(code, round)
    case STAKE_STATUS.WAITING_ARBITRATOR:
      return {
        code,
        tone: 'contested',
        // Before the period ends this means the loser did not fund in time.
        label: appealRunning ? 'Ruling stands' : 'Ruling final',
        detail: appealRunning ? 'loser did not fund' : 'awaiting enforcement',
      }
    case STAKE_STATUS.PENDING_WITHDRAWAL:
      return {
        code,
        tone: 'neutral',
        label: 'Withdrawal ready',
        detail: 'can be executed',
      }
    case STAKE_STATUS.REJECTED:
      return { code, tone: 'off', label: 'Rejected' }
    case STAKE_STATUS.REMOVED:
      return { code, tone: 'off', label: 'Removed' }
    case STAKE_STATUS.WITHDRAWN:
      return { code, tone: 'off', label: 'Withdrawn' }
    default:
      return undefined
  }
}

/**
 * Verbs a narrow row leaves out: its label already says which period runs.
 * Who funds an appeal it does not, so that verb stays.
 */
const SAID_BY_LABEL = new Set(['to challenge', 'until accepted'])

export const statusDetail = (
  status: EntryStatusView,
  now: number,
  short = false,
): string | undefined => {
  if (status.deadline) {
    const left = status.deadline - now
    const verb = status.deadlineVerb ?? 'left'
    if (left > 0)
      return `${formatDuration(left)} ${
        short && SAID_BY_LABEL.has(verb) ? 'left' : verb
      }`
    return status.passedDetail ?? status.detail
  }
  return status.detail ?? (status.since ? formatDate(status.since) : undefined)
}

const Line = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  max-width: 100%;
  vertical-align: middle;
  white-space: nowrap;
`

/* The ring takes the dot's place in the line: it is drawn 2px past it. */
const Ring = styled.svg<{ $tone: StatusTone }>`
  flex: 0 0 auto;
  width: 12px;
  height: 12px;
  margin: 0 -2px;
  color: var(--status-${({ $tone }) => $tone});
  transform: rotate(-90deg);

  circle {
    fill: none;
    stroke: currentColor;
    stroke-width: 2.5;
    stroke-linecap: butt;
  }

  circle:first-child {
    opacity: 0.25;
  }
`

/** The share of a running period that is left, 0 to 1. */
export const shareLeft = (
  status: EntryStatusView,
  now: number,
): number | undefined => {
  const { windowStart, deadline } = status
  if (!windowStart || !deadline || deadline <= windowStart || deadline <= now)
    return undefined
  return Math.min(1, (deadline - now) / (deadline - windowStart))
}

/** The time left of a running period as a ring that empties (0 to 1 left). */
export const TimeRing = ({
  left,
  tone,
}: {
  left: number
  tone: StatusTone
}) => (
  <Ring $tone={tone} viewBox="0 0 12 12" aria-hidden>
    <circle cx="6" cy="6" r="4.75" />
    {/* Never less than a sliver: the period is still running. */}
    <circle
      cx="6"
      cy="6"
      r="4.75"
      pathLength={100}
      strokeDasharray={`${Math.max(6, Math.round(left * 100))} 100`}
    />
  </Ring>
)

const Mark = ({ status, now }: { status: EntryStatusView; now: number }) => {
  const left = shareLeft(status, now)
  if (left === undefined) return <StatusDot $tone={status.tone} aria-hidden />
  return <TimeRing left={left} tone={status.tone} />
}

const Name = styled.span`
  color: var(--color-text);
  font-size: var(--fs-small);
  line-height: var(--lh-small);
  font-weight: 500;
`

/* The status, and what it says under it: at the right of a phone's row, at
   the left of a card's foot, in line with the label. */
const Stack = styled.span<{ $at: 'start' | 'end' }>`
  display: flex;
  flex-direction: column;
  align-items: flex-${({ $at }) => $at};
  max-width: 100%;
  text-align: ${({ $at }) => $at};

  > span {
    white-space: normal;
  }

  > span:last-child:not(:first-child) {
    padding-left: ${({ $at }) => ($at === 'start' ? 16 : 0)}px;
    font-size: 12px;
    line-height: 18px;
  }
`

/* One run of text, so the dot between the two stands midway. */
const Words = styled.span`
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
`

const Detail = styled.span`
  overflow: hidden;
  color: var(--color-muted);
  font-size: var(--fs-small);
  line-height: var(--lh-small);
  font-variant-numeric: tabular-nums;
  text-overflow: ellipsis;
`

export const EntryStatus = ({
  status,
  now,
  clock = true,
  stacked,
  short = stacked === 'end',
}: {
  status: EntryStatusView
  now: number
  /** Off where the page draws the same deadline as a clock right beside it. */
  clock?: boolean
  /** The detail under the label, both at that side: a phone's row, a card. */
  stacked?: 'start' | 'end'
  /** "3d 8h left", where the label or the place already says for what. */
  short?: boolean
}) => {
  const detail =
    clock || !status.deadline ? statusDetail(status, now, short) : undefined
  const deadline = status.deadline ?? 0
  const passed = deadline <= now
  const deadlineText = status.deadline
    ? status.deadlineName
      ? `${status.deadlineName} ${formatAbsolute(status.deadline)}${
          passed ? ' (passed)' : ''
        }`
      : `${passed ? 'Closed' : 'Closes'} ${formatAbsolute(status.deadline)}`
    : undefined
  const endText =
    status.windowEnd && status.windowEnd > deadline
      ? `the period closes ${formatAbsolute(status.windowEnd)}`
      : undefined
  const sinceText =
    !status.deadline && status.since
      ? `Since ${formatAbsolute(status.since)}`
      : undefined
  const title =
    [deadlineText, endText, sinceText].filter(Boolean).join(' · ') || undefined
  if (stacked)
    return (
      <Stack title={title} $at={stacked}>
        <Line>
          <Mark status={status} now={now} />
          <Name>{status.label}</Name>
        </Line>
        {detail && <Detail>{detail}</Detail>}
      </Stack>
    )
  return (
    <Line title={title}>
      <Mark status={status} now={now} />
      <Words>
        <Name>{status.label}</Name>
        {detail && <Detail> · {detail}</Detail>}
      </Words>
    </Line>
  )
}

export default EntryStatus
