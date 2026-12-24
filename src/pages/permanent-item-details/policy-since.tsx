import React from 'react'
import { formatAbsolute } from 'utils/time'
import { POLICY_RECENT_THRESHOLD_DAYS } from 'utils/format-updated-ago'
import { PolicyDate, PolicyDatePending } from 'components/curate/policy-date'
import { daysSince, formatSince } from 'utils/format-since'
import { toNum } from './facts'

/*
 * "· updated 3 months ago" after the Stake item's listing policy button. A
 * Stake list (PermanentGTCR) numbers its MetaEvidence by settings index from
 * 0, so the shared badge's log scan for odd IDs finds nothing here; the date
 * is read from the list's arbitration settings on the subgraph instead. A
 * settings change can keep the same policy file (only the arbitrator data
 * moves), so the run of newest settings that share the current policy is
 * walked back to its oldest entry, as the policy history merges them.
 */

export interface PolicySetting {
  timestamp?: string | number | null
  metadata?: { policyURI?: string | null } | null
}

/** When the policy in force took effect: unix seconds, or 0 if unknown. */
export const policyInForceSince = (
  settings: PolicySetting[] | undefined,
): number => {
  if (!settings?.length) return 0
  const newestFirst = [...settings].sort(
    (a, b) => toNum(b.timestamp) - toNum(a.timestamp),
  )
  const current = newestFirst[0].metadata?.policyURI
  let since = toNum(newestFirst[0].timestamp)
  if (!current) return since
  for (const setting of newestFirst.slice(1)) {
    if (setting.metadata?.policyURI !== current) break
    since = toNum(setting.timestamp) || since
  }
  return since
}

export const PolicySince = ({
  since,
  loading,
  now,
}: {
  /** Unix seconds; 0 when unknown. */
  since: number
  loading?: boolean
  now: number
}) => {
  if (!since) return loading ? <PolicyDatePending /> : null
  const recent = daysSince(since, now) < POLICY_RECENT_THRESHOLD_DAYS
  return (
    <PolicyDate
      recent={recent}
      title={`${recent ? 'Policy changed in the last 7 days · ' : 'In force since '}${formatAbsolute(since)}`}
    >
      updated {formatSince(since, now)}
    </PolicyDate>
  )
}

export default PolicySince
