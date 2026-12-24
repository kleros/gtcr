import { describe, expect, it } from 'vitest'
import { DISPUTE_STATUS } from 'utils/item-status'
import {
  readIndexedItem,
  settledAt,
  type IndexedItem,
  type IndexedRequest,
} from './indexed-item'

const NOW = 1_798_000_000

const request = (over: Partial<IndexedRequest> = {}): IndexedRequest => ({
  disputed: false,
  disputeID: '0',
  submissionTime: '1797900000',
  resolutionTime: '0',
  resolved: false,
  deposit: '30000000000000000000',
  rounds: [
    {
      appealPeriodStart: '0',
      appealPeriodEnd: '0',
      ruling: 'None',
      hasPaidRequester: false,
      hasPaidChallenger: false,
      amountPaidRequester: '0',
      amountPaidChallenger: '0',
    },
  ],
  ...over,
})

const item = (requests?: IndexedRequest[]): IndexedItem => ({
  itemID: '0x01',
  status: 'Registered',
  data: '/ipfs/QmFile/item.json',
  requests,
})

describe('readIndexedItem', () => {
  // Issue #407: a list's relayer adds entries directly, with no request, and
  // reading the first one took the whole page down.
  it.each([
    ['an empty list of requests', []],
    ['no requests field', undefined],
  ])('reads an entry with %s as settled, its amounts zero', (_, requests) => {
    const read = readIndexedItem(item(requests), NOW)
    expect(read.itemID).toBe('0x01')
    expect(read.disputed).toBe(false)
    expect(read.resolved).toBe(true)
    expect(read.deposit).toBeUndefined()
    expect(read.submissionTime.isZero()).toBe(true)
    expect(read.appealEnd.isZero()).toBe(true)
    expect(read.hasPaid).toEqual([false, false, false])
  })

  it('reads a request whose rounds are missing', () => {
    const read = readIndexedItem(item([request({ rounds: [] })]), NOW)
    expect(read.currentRuling).toBe(0)
    expect(read.submissionTime.toNumber()).toBe(1_797_900_000)
  })

  it('tells an open appeal from a dispute that is waiting or over', () => {
    const [round] = request().rounds
    const status = (over: Partial<IndexedRequest>, end: number) =>
      readIndexedItem(
        item([
          request({
            disputed: true,
            rounds: [{ ...round, appealPeriodEnd: String(end) }],
            ...over,
          }),
        ]),
        NOW,
      ).disputeStatus
    expect(status({}, 0)).toBe(DISPUTE_STATUS.WAITING)
    expect(status({}, NOW + 60)).toBe(DISPUTE_STATUS.APPEALABLE)
    expect(status({}, NOW - 60)).toBe(DISPUTE_STATUS.WAITING)
    expect(status({ resolved: true }, NOW + 60)).toBe(DISPUTE_STATUS.SOLVED)
  })
})

describe('settledAt', () => {
  it('is when the last request ended', () => {
    expect(
      settledAt({
        requests: [request({ resolved: true, resolutionTime: '1797950000' })],
      }),
    ).toBe(1_797_950_000)
  })

  it('is nothing while a request is open, or where there never was one', () => {
    expect(settledAt({ requests: [request()] })).toBeUndefined()
    expect(settledAt({ requests: [] })).toBeUndefined()
    expect(settledAt({})).toBeUndefined()
    expect(
      settledAt({
        requests: [request({ resolved: true, resolutionTime: null })],
      }),
    ).toBeUndefined()
  })
})
