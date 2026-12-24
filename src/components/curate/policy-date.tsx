import React from 'react'
import styled from 'styled-components'
import { SkeletonBlock, StatusDot } from './primitives'

/*
 * When a listing policy last changed, right after the words that open it:
 * "Listing policy · updated 5 months ago". A policy changed in the last days
 * carries a dot, because entries are judged by the policy in force now.
 */

const Said = styled.span`
  /* Its own words, not the link's: an underline stops before them. */
  display: inline-block;
  color: var(--color-muted);
  font-weight: 400;
  white-space: nowrap;

  &::before {
    content: '·';
    /* Seen, never read out as part of a button's name. */
    content: '·' / '';
    margin: 0 0.32em;
  }

  &[data-recent] {
    color: var(--color-text);
  }

  > span {
    margin-right: 6px;
    vertical-align: 0.08em;
  }
`

export const PolicyDate = ({
  recent,
  title,
  children,
}: {
  recent: boolean
  title?: string
  children: React.ReactNode
}) => (
  <Said data-recent={recent ? '' : undefined} title={title}>
    {recent && <StatusDot $tone="contested" aria-hidden />}
    {children}
  </Said>
)

/** Holds its place while the date is read. */
export const PolicyDatePending = () => (
  <span role="status" aria-label="Checking for policy updates">
    <SkeletonBlock
      as="span"
      $width="112px"
      $height="8px"
      style={{ display: 'inline-block', marginLeft: 10 }}
    />
  </span>
)
