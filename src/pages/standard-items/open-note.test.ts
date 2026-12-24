import { describe, expect, it } from 'vitest'
import { BigNumber } from 'ethers'
import { openNote } from './open-note'

const xdai = (amount: number) =>
  BigNumber.from(10)
    .pow(17)
    .mul(amount * 10)
const wei = (amount: number) => xdai(amount).toString()
const format = (amount: BigNumber) =>
  `${amount.div(BigNumber.from(10).pow(17)).toNumber() / 10} xDAI`

describe('openNote', () => {
  it('says what a challenge takes and what it pays', () => {
    expect(
      openNote({
        deposits: [wei(30), wei(30)],
        challenge: [xdai(21.6)],
        jurors: true,
        format,
      }),
    ).toBe(
      'A challenge takes a deposit of 21.6 xDAI. If the jurors side with you, it comes back with a bounty of 30 xDAI.',
    )
  })

  it('names no amount that differs from one request to the next', () => {
    const said = openNote({
      deposits: [wei(30), wei(12)],
      challenge: [xdai(21.6), xdai(9)],
      jurors: true,
      format,
    })
    expect(said).toBe(
      'A challenge takes a deposit. If the jurors side with you, it comes back with the requester’s deposit as a bounty.',
    )
  })

  it('calls no other arbitrator a jury, and promises no bounty of nothing', () => {
    expect(
      openNote({
        deposits: ['0'],
        challenge: [xdai(1)],
        jurors: false,
        format,
      }),
    ).toBe(
      'A challenge takes a deposit of 1 xDAI. If the arbitrator sides with you, it comes back.',
    )
  })

  it('says nothing with no open request, and guesses no missing deposit', () => {
    expect(
      openNote({ deposits: [], challenge: [xdai(1)], jurors: true, format }),
    ).toBeUndefined()
    expect(
      openNote({
        deposits: [undefined, wei(30)],
        challenge: [undefined],
        jurors: true,
        format,
      }),
    ).not.toMatch(/\d/)
  })
})
