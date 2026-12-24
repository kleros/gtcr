import React from 'react'
import styled, { keyframes } from 'styled-components'
import { StatusDot } from 'components/curate/primitives'

/*
 * How current the page's figures are, as one quiet line. It says "Live", its
 * dot pulsing, only about a load it has, recent and read without error. Before the first load
 * there is nothing to call live, so it says it is connecting; a read that
 * failed with nothing to show says the indexers are not answering; and when
 * some chain did not answer, it names the chain, because the figures beside
 * it are then short.
 */

/** What the line says about the figures. */
export type LoadState =
  /** No load yet: the first read is running. */
  | 'connecting'
  /** Nothing to show: the read failed, or no list in scope answered. */
  | 'down'
  /** Some chain in scope did not answer: the figures may be incomplete. */
  | 'partial'
  /** A recent load, and the last read worked. */
  | 'live'
  /** An older load (saved, or the tab was in the background), or a load whose refresh failed. */
  | 'aged'

export const loadState = ({
  loaded,
  failed,
  unanswered,
  partial,
  live,
}: {
  /** A load is on screen. */
  loaded: boolean
  /** The last read failed (React Query's isError). */
  failed: boolean
  /** No list in scope loaded: the indexers did not answer. */
  unanswered: boolean
  /** Some chain in scope did not answer. */
  partial: boolean
  /** The load is recent (query.ts: isLiveLoad). */
  live: boolean
}): LoadState => {
  if (!loaded) return failed ? 'down' : 'connecting'
  if (unanswered) return 'down'
  if (partial) return 'partial'
  return live && !failed ? 'live' : 'aged'
}

/** The figures are short or missing: said above them, not under them. */
export const isTrouble = (state: LoadState) =>
  state === 'down' || state === 'partial'

const TONE = {
  connecting: 'neutral',
  down: 'off',
  partial: 'contested',
  live: 'registered',
  aged: 'neutral',
} as const

const pulse = keyframes`
  from { box-shadow: 0 0 0 0 color-mix(in srgb, var(--status-registered) 55%, transparent); }
  70%, to { box-shadow: 0 0 0 7px transparent; }
`

const Line = styled.p`
  display: flex;
  align-items: center;
  margin: 0;
  color: var(--color-faint);
  font-size: 13px;
  line-height: 18px;

  > :first-child {
    width: 6px;
    height: 6px;
    margin-right: 7px;
  }

  &[data-state='live'] {
    color: var(--color-muted);

    > :first-child {
      animation: ${pulse} 2.4s ease-out infinite;
    }

    [role='status'] {
      color: var(--color-text);
      font-weight: 500;
    }

    @media (prefers-reduced-motion: reduce) {
      > :first-child {
        animation: none;
      }
    }
  }

  /* A page with figures missing says so in a voice that is heard. */
  &[data-trouble] {
    color: var(--color-text);
    font-size: 14px;
    line-height: 20px;
  }
`

export const LoadStateLine = ({
  state,
  refreshing,
  partialNames,
  updated,
  className,
}: {
  state: LoadState
  /** A newer load is on its way (said instead of "Not live"). */
  refreshing?: boolean
  /** The chains whose data did not load, named, when `state` is partial. */
  partialNames?: string
  /** "updated 3 min ago", after the state, when the load's age is worth saying. */
  updated?: string
  className?: string
}) => (
  <Line
    className={className}
    data-state={state}
    data-trouble={isTrouble(state) ? '' : undefined}
  >
    {/* Only the state is announced: the age after it changes every minute,
        and a live region would read it out each time. */}
    <StatusDot $tone={TONE[state]} aria-hidden />
    <span role="status">
      {state === 'live'
        ? 'Live'
        : state === 'aged'
          ? refreshing
            ? 'Refreshing'
            : 'Not live'
          : state === 'connecting'
            ? 'Connecting to the indexers'
            : state === 'down'
              ? 'The indexers are not answering'
              : `Some ${partialNames} data did not load, so figures may be incomplete`}
    </span>
    {updated && <span>&nbsp;· {updated}</span>}
  </Line>
)
