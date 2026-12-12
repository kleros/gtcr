import { BigNumber } from 'ethers'
import { describe, expect, it } from 'vitest'
import { PARTY, SUBGRAPH_RULING } from 'utils/status-constants'
import {
  fundingSides,
  sharePercent,
  type FundingRound,
} from './appeal-funding-sides'

const XDAI = BigNumber.from(10).pow(18)
const START = 1_800_000_000
// An odd length, so the half falls where the contracts' integer division
// puts it: floor((end - start) / 2) after the start.
const END = START + 194_401
const HALF = START + 97_200

const FEES = {
  requester: {
    required: XDAI.mul(1512).div(10),
    reward: XDAI.mul(504).div(10),
  },
  challenger: {
    required: XDAI.mul(1008).div(10),
    reward: XDAI.mul(1008).div(10),
  },
}

const round = (overrides: Partial<FundingRound> = {}): FundingRound => ({
  ruling: SUBGRAPH_RULING.REJECT,
  hasPaidRequester: false,
  hasPaidChallenger: false,
  amountPaidRequester: '0',
  amountPaidChallenger: '0',
  appealPeriodStart: String(START),
  appealPeriodEnd: String(END),
  ...overrides,
})

const sides = (
  r: FundingRound,
  chainTime = START + 10,
  requesterName = 'submitter',
) => fundingSides({ round: r, requesterName, ...FEES, chainTime })

describe('fundingSides', () => {
  it('lists the requester, then the challenger, each with the party fundAppeal takes', () => {
    const [first, second] = sides(round())
    expect(first).toMatchObject({ party: PARTY.REQUESTER, name: 'submitter' })
    expect(second).toMatchObject({
      party: PARTY.CHALLENGER,
      name: 'challenger',
    })
    // A removal's requester is named as such.
    const [removal] = sides(round(), START + 10, 'requester')
    expect(removal).toMatchObject({ party: PARTY.REQUESTER, name: 'requester' })
  })

  it('gives the side the jurors ruled against until the half, the other until the end', () => {
    // Ruled for the challenger: the submitter is losing.
    const [submitter, challenger] = sides(round())
    expect(submitter).toMatchObject({
      role: 'losing',
      deadline: HALF,
      open: true,
    })
    expect(challenger).toMatchObject({
      role: 'winning',
      deadline: END,
      open: true,
    })
    // Ruled for the submitter: the other way round.
    const [winner, loser] = sides(round({ ruling: SUBGRAPH_RULING.ACCEPT }))
    expect(winner).toMatchObject({ role: 'winning', deadline: END })
    expect(loser).toMatchObject({ role: 'losing', deadline: HALF })
  })

  it('gives both sides the whole period, and no role, when jurors refused to rule', () => {
    const [submitter, challenger] = sides(
      round({ ruling: SUBGRAPH_RULING.NONE }),
    )
    expect(submitter).toMatchObject({ deadline: END, open: true })
    expect(challenger).toMatchObject({ deadline: END, open: true })
    expect(submitter.role).toBeUndefined()
    expect(challenger.role).toBeUndefined()
  })

  it('closes a side once the contract counts it funded, or once its time is up', () => {
    const [funded] = sides(round({ hasPaidRequester: true }))
    expect(funded).toMatchObject({ funded: true, share: 1, open: false })
    // The losing side's half is over; the winning side still has time.
    const [late, still] = sides(round(), HALF)
    expect(late.open).toBe(false)
    expect(still.open).toBe(true)
    // At the end nobody can fund.
    expect(sides(round(), END).some((side) => side.open)).toBe(false)
  })

  it('reads the share raised from the amounts, never past the whole fee', () => {
    const [submitter, challenger] = sides(
      round({
        amountPaidRequester: XDAI.mul(648).div(10).toString(),
        amountPaidChallenger: XDAI.mul(200).toString(),
      }),
    )
    expect(submitter.share).toBeCloseTo(0.4285, 4)
    expect(submitter.paid.toString()).toBe(XDAI.mul(648).div(10).toString())
    expect(submitter.required.eq(FEES.requester.required)).toBe(true)
    expect(submitter.reward.eq(FEES.requester.reward)).toBe(true)
    // More than the fee in, but not flagged funded yet: drawn full.
    expect(challenger.share).toBe(1)
    expect(challenger.funded).toBe(false)
  })

  it('reads nothing raised from a missing or unreadable amount', () => {
    const [submitter, challenger] = sides(
      round({
        amountPaidRequester: null,
        amountPaidChallenger: 'not a number',
      }),
    )
    expect(submitter.share).toBe(0)
    expect(challenger.share).toBe(0)
  })
})

describe('sharePercent', () => {
  it('prints 100 only for a side the contract counts funded', () => {
    expect(sharePercent({ funded: true, share: 1 })).toBe('100')
    expect(sharePercent({ funded: false, share: 0.996 })).toBe('99')
    expect(sharePercent({ funded: false, share: 1 })).toBe('99')
  })

  it('rounds down, and shows a sliver as under 1', () => {
    expect(sharePercent({ funded: false, share: 0.4285 })).toBe('42')
    expect(sharePercent({ funded: false, share: 0.004 })).toBe('<1')
    expect(sharePercent({ funded: false, share: 0 })).toBe('0')
  })
})
