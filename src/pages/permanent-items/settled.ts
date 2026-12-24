import { STATUS_CODE } from 'utils/permanent-item-status'

/*
 * When a Stake entry that nothing is running on got the status it has, in
 * Unix seconds: accepted once its period passed with no challenge, off the
 * list when its last listing ended.
 */

const seconds = (value: unknown): number => {
  const number = Number(value)
  return Number.isFinite(number) && number > 0 ? number : 0
}

const OFF = new Set<number>([
  STATUS_CODE.REJECTED,
  STATUS_CODE.REMOVED,
  STATUS_CODE.WITHDRAWN,
])

export const stakeSettledAt = (
  item: {
    status: string
    includedAt?: string
    submissions?: { finishedAt?: string | null }[]
  },
  code: number | undefined,
  periods: { submissionPeriod?: unknown; reinclusionPeriod?: unknown },
): number | undefined => {
  if (code === undefined) return undefined
  if (OFF.has(code))
    return seconds(item.submissions?.[0]?.finishedAt) || undefined
  if (code !== STATUS_CODE.ACCEPTED) return undefined
  const included = seconds(item.includedAt)
  const period = seconds(
    item.status === 'Reincluded'
      ? periods.reinclusionPeriod
      : periods.submissionPeriod,
  )
  return included ? included + period : undefined
}
