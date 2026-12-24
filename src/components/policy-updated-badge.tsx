import React, { useMemo } from 'react'
import useUrlChainId from 'hooks/use-url-chain-id'
import { usePolicyHistory } from 'hooks/use-policy-history'
import type { PolicyListKind } from 'utils/fetch-policy-history'
import {
  formatUpdatedAgo,
  POLICY_RECENT_THRESHOLD_DAYS,
} from 'utils/format-updated-ago'
import { PolicyDate, PolicyDatePending } from 'components/curate/policy-date'

interface PolicyUpdatedBadgeProps {
  registryAddress?: string | null
  /** Standard or Stake: they mark their policy events differently. */
  kind: PolicyListKind
}

/**
 * "updated N days ago" annotation rendered next to the policy link.
 * Uses the `'latest'` mode so it only scans backwards until the first hit,
 * warmed by the `'full'` cache whenever the user has already opened the
 * policy history.
 */
const PolicyUpdatedBadge: React.FC<PolicyUpdatedBadgeProps> = ({
  registryAddress,
  kind,
}) => {
  const chainId = useUrlChainId()
  const {
    data: historyData,
    isLoading,
    isFetching,
  } = usePolicyHistory(
    registryAddress ?? undefined,
    chainId ?? undefined,
    kind,
    'latest',
  )

  const updatedInfo = useMemo(() => {
    const current = historyData?.[0]
    if (!current) return null
    return formatUpdatedAgo(current.startDate)
  }, [historyData])

  if (!registryAddress) return null

  if (updatedInfo) {
    const recent = updatedInfo.days < POLICY_RECENT_THRESHOLD_DAYS
    return (
      <PolicyDate
        recent={recent}
        title={recent ? 'Policy changed in the last 7 days' : undefined}
      >
        {updatedInfo.text}
      </PolicyDate>
    )
  }

  return isLoading || isFetching ? <PolicyDatePending /> : null
}

export default PolicyUpdatedBadge
