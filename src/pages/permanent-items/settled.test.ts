import { describe, expect, it } from 'vitest'
import { STATUS_CODE } from 'utils/permanent-item-status'
import { stakeSettledAt } from './settled'

const PERIODS = { submissionPeriod: '3600', reinclusionPeriod: '7200' }

describe('stakeSettledAt', () => {
  it('counts an accepted entry from the end of the period it passed', () => {
    const at = (status: string) =>
      stakeSettledAt(
        { status, includedAt: '1000000' },
        STATUS_CODE.ACCEPTED,
        PERIODS,
      )
    expect(at('Submitted')).toBe(1_003_600)
    expect(at('Reincluded')).toBe(1_007_200)
  })

  it('takes the end of its last listing for one off the list', () => {
    const item = {
      status: 'Absent',
      includedAt: '1000000',
      submissions: [{ finishedAt: '2000000' }],
    }
    for (const code of [
      STATUS_CODE.REJECTED,
      STATUS_CODE.REMOVED,
      STATUS_CODE.WITHDRAWN,
    ])
      expect(stakeSettledAt(item, code, PERIODS)).toBe(2_000_000)
  })

  it('knows no day where the chain gives none, or nothing is settled', () => {
    expect(
      stakeSettledAt({ status: 'Absent' }, STATUS_CODE.REMOVED, PERIODS),
    ).toBeUndefined()
    expect(
      stakeSettledAt(
        { status: 'Submitted', includedAt: '1000000' },
        STATUS_CODE.PENDING,
        PERIODS,
      ),
    ).toBeUndefined()
    expect(
      stakeSettledAt({ status: 'Submitted' }, undefined, PERIODS),
    ).toBeUndefined()
  })
})
