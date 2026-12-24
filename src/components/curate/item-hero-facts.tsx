import React, { useEffect, useRef, useState } from 'react'
import styled from 'styled-components'
import { formatAbsolute } from 'utils/time'
import { formatSince } from 'utils/format-since'
import { CurateIcon } from './icons'
import { CuratorAddress } from './chrome-address'
import { VisuallyHidden, truncateMiddle } from './primitives'

/*
 * The entry page's facts line, beside its status: when the request was
 * made, who made it and who challenged it. One component for the Standard
 * and the Stake page, so the two lines cannot drift apart.
 *
 * It is a line and not a strip of figures: what the entry says is what a
 * reader came for, and it starts right under it. Where the status already
 * names the request ("Submitted"), the line only says when and by whom, so
 * the two read as one sentence. While a case is live it also names the
 * bounty, what the dispute is over: nothing else on the page says it while
 * jurors decide (the action card that leads with it out of court is not
 * drawn then).
 */

const FactsLine = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0 10px;
  min-width: 0;
  color: var(--color-muted);
  font-size: var(--fs-small);
  line-height: 24px;

  > span {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 5px;
    min-width: 0;
  }

  b {
    color: var(--color-text);
    font-weight: 500;
    font-variant-numeric: tabular-nums;
  }
`

/*
 * The item ID, as one control: a click anywhere on it copies the full ID.
 * There is no page an ID could open (the entry page is its permalink), so
 * copying is what it is for. It takes the address controls' type (Geist
 * Mono at the data size) and their hover, and its icon reports the copy in
 * place, so nothing in the row moves.
 *
 * Its name starts with its own visible text, the shortened ID, and then
 * says what it does ("0x0100cc…2b6263, copy item ID"): a name of "Copy item
 * ID" alone hid the ID from a screen reader and gave a voice user no name
 * matching what they see (WCAG 2.5.3). The title, the full ID and the hint,
 * is its description, so the whole ID can be heard too. The copy report is
 * a live region beside the button, not inside it, so it is never read as
 * part of the name.
 */
const IdButton = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  min-height: 24px;
  margin: 0;
  padding: 0;
  border: 0;
  background: none;
  color: var(--color-text);
  font-family: var(--font-mono);
  font-size: var(--fs-data);
  line-height: var(--lh-data);
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  cursor: copy;
  transition: color var(--motion);

  svg {
    flex: 0 0 auto;
    color: var(--color-faint);
    transition: color var(--motion);
  }

  &:hover {
    color: var(--color-primary);
  }

  &:hover svg {
    color: var(--color-text);
  }

  &[data-state='copied'] svg {
    color: var(--status-registered);
  }

  &[data-state='failed'] svg {
    color: var(--status-off);
  }
`

type CopyState = 'idle' | 'copied' | 'failed'

export const CopyId = ({ id }: { id: string }) => {
  const [state, setState] = useState<CopyState>('idle')
  const timer = useRef<number>()
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const settle = (next: CopyState) => {
    setState(next)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setState('idle'), 1500)
  }

  const shown = truncateMiddle(id, 8, 6)
  return (
    <>
      <IdButton
        type="button"
        data-state={state}
        title={`${id} · click to copy`}
        aria-label={`${shown}, copy item ID`}
        onClick={() => {
          if (!navigator.clipboard) {
            settle('failed')
            return
          }
          navigator.clipboard
            .writeText(id)
            .then(() => settle('copied'))
            .catch(() => settle('failed'))
        }}
      >
        {shown}
        <CurateIcon name={state === 'copied' ? 'check' : 'copy'} size={13} />
      </IdButton>
      <VisuallyHidden role="status">
        {state === 'copied'
          ? 'Item ID copied'
          : state === 'failed'
            ? 'Item ID could not be copied'
            : ''}
      </VisuallyHidden>
    </>
  )
}

export interface HeroFactsProps {
  /** The request's date: "Submitted", "Removal requested", "Reincluded". */
  when?: { label: string; at: number }
  /** What the status beside the line already says, so it is not said twice. */
  status?: string
  /** What a live case is over, per coin. Only while one is live. */
  bounty?: { figure: string; symbol: string; title?: string }
  /** The requester or submitter: a person, so their Curate profile. */
  by?: string
  /** The challenger, while their challenge is part of this request. */
  challengedBy?: string
  now: number
}

export const HeroFacts = ({
  when,
  status,
  bounty,
  by,
  challengedBy,
  now,
}: HeroFactsProps) => (
  <FactsLine>
    {(when || by) && (
      <span>
        {when &&
          (when.label === status ? (
            <VisuallyHidden>{when.label}</VisuallyHidden>
          ) : (
            when.label
          ))}
        {when && (
          <b title={when.at ? formatAbsolute(when.at) : undefined}>
            {when.at ? formatSince(when.at, now) : '—'}
          </b>
        )}
        {by && (
          <>
            by <CuratorAddress address={by} />
          </>
        )}
      </span>
    )}
    {challengedBy && (
      <span>
        Challenged by <CuratorAddress address={challengedBy} />
      </span>
    )}
    {bounty && (
      <span title={bounty.title}>
        Bounty{' '}
        <b>
          {bounty.figure} {bounty.symbol}
        </b>
      </span>
    )}
  </FactsLine>
)

export default HeroFacts
