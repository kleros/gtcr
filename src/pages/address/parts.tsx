import React from 'react'
import { formatAbsolute } from 'utils/time'
import { formatSince } from 'utils/format-since'
import { Small } from 'components/curate/primitives'

/**
 * "3h 12m ago", past two days "12 days ago", "2 years ago": the entry
 * pages' form, never "812d 6h ago". The absolute UTC time on hover.
 */
export const When = ({ timestamp, now }: { timestamp: number; now: number }) =>
  timestamp > 0 ? (
    <time
      dateTime={new Date(timestamp * 1000).toISOString()}
      title={formatAbsolute(timestamp)}
    >
      {formatSince(timestamp, now)}
    </time>
  ) : (
    <Small $faint>—</Small>
  )
