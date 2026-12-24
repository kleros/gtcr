import React, { useEffect, useState } from 'react'
import styled from 'styled-components'
import { formatAbsolute, formatDuration } from 'utils/time'
import { reveal } from 'components/curate/motion/reveal'
import {
  ChainChip,
  Label,
  StatusDot,
  Surface,
  type StatusTone,
} from 'components/curate/primitives'
import { formatAmount, type Amount } from './amounts'

/*
 * What is sent and what becomes of it, read like a checkout's summary: the
 * entry, the exact amount and what it is made of, how long the list's window
 * lasts and when it would end, the outcomes as a small tree whose dots are
 * the entry's status at the end of each branch, then the policy and the
 * action. Every figure comes from the list's own contracts.
 */

export interface ReceiptPart {
  key: string
  label: string
  amount?: Amount
}

export interface Outcome {
  key: string
  /** The entry's status at the end of this branch. */
  tone: StatusTone
  title: string
  status: string
  /**
   * The money at the end of this branch, e.g. "51.6 xDAI back"; one line per
   * asset or part when there are several ("−300 sDAI", "−36 xDAI").
   */
  figure?: string | string[]
  note?: string
  children?: Outcome[]
}

export interface WindowTerms {
  seconds: number
  /** "Challenge period" or "Submission period". */
  label: string
  /** The label of the window's end ("Ends about", "Accepted about"). */
  endLabel: string
  /** What a zero-length window means on this list. */
  noneText: string
}

const shortDate = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
  timeZone: 'UTC',
})

const Panel = styled(Surface)`
  display: flex;
  flex-direction: column;
  padding: 20px 24px;
  ${reveal}

  @media (max-width: 720px) {
    padding: 18px 16px;
  }
`

const Block = styled.div`
  padding: 16px 0;
  border-top: 1px solid var(--glass-border);

  &:first-child {
    padding-top: 0;
    border-top: 0;
  }

  &:last-child {
    padding-bottom: 0;
  }
`

const TopRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 6px;
`

const Big = styled.div`
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 0 8px;
  color: var(--color-text);
  font-family: var(--font-figure, var(--font-display));
  font-size: 40px;
  line-height: 44px;
  font-weight: 500;
  letter-spacing: -0.035em;
  font-variant-numeric: tabular-nums;

  small {
    color: var(--color-muted);
    font-size: 20px;
    line-height: 1;
    font-weight: 500;
    letter-spacing: -0.02em;
  }
`

const Extra = styled.div`
  margin-top: 4px;
  color: var(--color-muted);
  font-size: var(--fs-body);
  line-height: var(--lh-body);

  b {
    color: var(--color-text);
    font-weight: 500;
    font-variant-numeric: tabular-nums;
  }
`

const Rows = styled.dl`
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 12px 0 0;
  font-size: var(--fs-body);
  line-height: var(--lh-body);

  > div {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 4px 16px;
  }

  dt {
    min-width: 0;
    color: var(--color-muted);
  }

  dd {
    margin: 0;
    color: var(--color-text);
    font-weight: 500;
    font-variant-numeric: tabular-nums;
    text-align: right;
    white-space: nowrap;
  }

  /* What a missing window means is a sentence. */
  dd[data-text] {
    font-weight: 400;
    white-space: normal;
  }
`

const Tree = styled.ol`
  display: flex;
  flex-direction: column;
  gap: 14px;
  margin: 10px 0 0;
  padding: 0;
  list-style: none;
`

/** A branch under a node: elbows run from the parent's dot to each child. */
const Branch = styled.ol`
  display: flex;
  flex-direction: column;
  gap: 12px;
  grid-column: 1 / -1;
  margin: 12px 0 0;
  padding: 0 0 0 22px;
  list-style: none;
`

const Node = styled.li`
  position: relative;
  display: grid;
  grid-template-columns: 8px minmax(0, 1fr) auto;
  align-items: baseline;
  gap: 1px 12px;

  > span:first-child {
    transform: translateY(-1px);
  }

  ${Branch} > &::before,
  ${Branch} > &:not(:last-child)::after {
    content: '';
    position: absolute;
    left: -18px;
    border-left: 1px solid var(--color-border-strong);
    pointer-events: none;
  }

  ${Branch} > &::before {
    top: -12px;
    height: 21px;
    width: 12px;
    border-bottom: 1px solid var(--color-border-strong);
    border-bottom-left-radius: 6px;
  }

  ${Branch} > &:first-child::before {
    top: -20px;
    height: 29px;
  }

  ${Branch} > &:not(:last-child)::after {
    top: 9px;
    bottom: -12px;
  }
`

const NodeTitle = styled.div`
  min-width: 0;
  color: var(--color-text);
  font-size: var(--fs-body);
  line-height: var(--lh-body);
  font-weight: 500;
`

const NodeFigure = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  color: var(--color-text);
  font-size: var(--fs-body);
  line-height: var(--lh-body);
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  text-align: right;
  white-space: nowrap;
`

/** The entry's status at the end of the branch, then what it means. */
const NodeNote = styled.div`
  grid-column: 2 / -1;
  color: var(--color-muted);
  font-size: var(--fs-small);
  line-height: var(--lh-small);
  text-wrap: pretty;
`

const Policy = styled.p`
  margin: 0 0 12px;
  color: var(--color-muted);
  font-size: var(--fs-small);
  line-height: var(--lh-small);
`

const OutcomeNode = ({ outcome }: { outcome: Outcome }) => (
  <Node>
    <StatusDot $tone={outcome.tone} aria-hidden />
    <NodeTitle>{outcome.title}</NodeTitle>
    <NodeFigure>
      {(Array.isArray(outcome.figure)
        ? outcome.figure
        : outcome.figure
          ? [outcome.figure]
          : []
      ).map((line) => (
        <span key={line}>{line}</span>
      ))}
    </NodeFigure>
    <NodeNote>
      {outcome.status}
      {outcome.note ? ` · ${outcome.note}` : ''}
    </NodeNote>
    {outcome.children && (
      <Branch>
        {outcome.children.map((child) => (
          <OutcomeNode key={child.key} outcome={child} />
        ))}
      </Branch>
    )}
  </Node>
)

/** Ticks once a minute: the window's end date moves with the clock. */
const useMinute = () => {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000))
  useEffect(() => {
    const id = window.setInterval(
      () => setNow(Math.floor(Date.now() / 1000)),
      60_000,
    )
    return () => window.clearInterval(id)
  }, [])
  return now
}

export const DepositPanel = ({
  chainId,
  preview,
  headline,
  extra,
  parts,
  period: terms,
  outcomes,
  policy,
  action,
  className,
}: {
  chainId?: number
  /** The entry as the list will read it. */
  preview?: React.ReactNode
  /** The amount in the big figure (the total, or the stake). */
  headline?: Amount
  /** A second asset sent with it (Stake Curate's arbitration deposit). */
  extra?: { label: string; amount?: Amount }
  parts: ReceiptPart[]
  period?: WindowTerms
  outcomes: Outcome[]
  policy?: React.ReactNode
  action: React.ReactNode
  className?: string
}) => {
  const now = useMinute()
  // The parts add up to the figure only when every one is the same asset; a
  // stake and its arbitration deposit are said by the figure and its extra.
  const [first] = parts
  const summed =
    parts.length > 1 &&
    parts.every((part) => part.amount?.symbol === first.amount?.symbol)
  const end = terms ? now + terms.seconds : 0

  return (
    <Panel
      $padding="none"
      role="group"
      aria-label="What happens next"
      className={className}
      style={{ ['--i' as string]: 1 }}
    >
      {preview && <Block>{preview}</Block>}

      <Block>
        <TopRow>
          <Label>You send now</Label>
          {chainId ? <ChainChip chainId={chainId} size="sm" /> : null}
        </TopRow>
        <Big>
          {headline ? (
            <>
              {formatAmount(headline.value, headline.decimals)}
              <small>{headline.symbol}</small>
            </>
          ) : (
            '—'
          )}
        </Big>
        {extra && (
          <Extra>
            +{' '}
            <b>
              {extra.amount
                ? formatAmount(extra.amount.value, extra.amount.decimals)
                : '—'}
            </b>{' '}
            {extra.amount?.symbol} {extra.label}
          </Extra>
        )}
        <Rows>
          {summed &&
            parts.map((part) => (
              <div key={part.key}>
                <dt>{part.label}</dt>
                <dd>
                  {part.amount
                    ? `${formatAmount(part.amount.value, part.amount.decimals)} ${part.amount.symbol}`
                    : '—'}
                </dd>
              </div>
            ))}
          {terms && (
            <div>
              <dt>{terms.label}</dt>
              {terms.seconds > 0 ? (
                <dd>{formatDuration(terms.seconds)}</dd>
              ) : (
                <dd data-text>{terms.noneText}</dd>
              )}
            </div>
          )}
          {terms && terms.seconds > 0 && (
            <div>
              <dt>{terms.endLabel}</dt>
              <dd
                title={`If the transaction is mined now: ${formatAbsolute(end)}`}
              >
                {shortDate.format(new Date(end * 1000))} UTC
              </dd>
            </div>
          )}
        </Rows>
      </Block>

      <Block>
        <Label>What happens next</Label>
        <Tree>
          {outcomes.map((outcome) => (
            <OutcomeNode key={outcome.key} outcome={outcome} />
          ))}
        </Tree>
      </Block>

      <Block>
        {policy && <Policy>{policy}</Policy>}
        {action}
      </Block>
    </Panel>
  )
}

export default DepositPanel
