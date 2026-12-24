import { describe, expect, it } from 'vitest'
import {
  checkSubject,
  compareToken,
  submitterRecord,
  tokenClaims,
  tokenColumns,
} from './entry-checks'

const ADDRESS = '0x66260C69d03837016d88c9877e61e08Ef74C59F2'

describe('checkSubject', () => {
  it('takes a rich address on the chain it names, not the list’s', () => {
    expect(
      checkSubject(
        [
          { label: 'Name', type: 'text', value: 'Router' },
          {
            label: 'Address',
            type: 'rich address',
            value: `eip155:8453:${ADDRESS}`,
          },
        ],
        100,
      ),
    ).toEqual({
      address: ADDRESS,
      network: 'Base Mainnet',
      chainId: 8453,
      readable: true,
    })
  })

  it('reads a plain address on the list’s own chain', () => {
    expect(
      checkSubject([{ type: 'address', value: ADDRESS }], 100),
    ).toMatchObject({ address: ADDRESS, chainId: 100, network: 'Gnosis Chain' })
  })

  it('names a network it cannot read, and says it cannot', () => {
    expect(
      checkSubject(
        [
          {
            type: 'rich address',
            value:
              'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp:9FqpY62e1HqSqDvXXnx4DhTqErS27ngrvXsJVzhtpump',
          },
        ],
        100,
      ),
    ).toMatchObject({ network: 'Solana', chainId: undefined, readable: false })
  })

  it.each([
    ['a malformed address', { type: 'address', value: '0x1234' }],
    [
      'a malformed rich address',
      { type: 'rich address', value: 'eip155:1:0x12' },
    ],
    ['an address typed as text', { type: 'text', value: ADDRESS }],
    ['a value that is no text', { type: 'address', value: { toString: 1 } }],
    ['no value', { type: 'address' }],
  ])('has nothing to check in %s', (_, field) => {
    expect(checkSubject([field], 100)).toBeUndefined()
  })
})

describe('tokenClaims', () => {
  it('reads the token’s columns by name, whatever their case', () => {
    expect(
      tokenClaims([
        { label: 'Name', value: 'Dai' },
        { label: ' SYMBOL ', value: 'DAI' },
        { label: 'Decimals', value: 18 },
      ]),
    ).toEqual({ name: 'Dai', symbol: 'DAI', decimals: '18' })
  })

  it('claims nothing about a token when only a name is asked for', () => {
    expect(tokenClaims([{ label: 'Name', value: 'Vitalik' }])).toBeUndefined()
  })
})

describe('tokenColumns', () => {
  it('finds the columns a token’s contract can answer', () => {
    const name = { label: 'Token name' }
    const decimals = { label: 'Decimals' }
    expect(tokenColumns([name, { label: 'Website' }, decimals])).toEqual({
      name,
      decimals,
    })
  })

  it('finds none on a list that is not about tokens', () => {
    expect(
      tokenColumns([{ label: 'Name' }, { label: 'Contract address' }]),
    ).toBeUndefined()
  })
})

describe('compareToken', () => {
  const facts = { isContract: true, name: 'Dai', symbol: 'DAI', decimals: 18 }

  it('sorts each claim into same, different or unanswered', () => {
    expect(
      compareToken(
        { name: 'DAI Stablecoin', symbol: 'DAI', decimals: '18' },
        facts,
      ),
    ).toEqual({
      same: ['symbol', 'decimals'],
      different: [{ fact: 'name', onChain: 'Dai' }],
      silent: [],
    })
    expect(
      compareToken({ symbol: 'DAI', decimals: '6' }, { isContract: true }),
    ).toEqual({ same: [], different: [], silent: ['symbol', 'decimals'] })
  })

  it('is exact: a different case is a different symbol', () => {
    expect(compareToken({ symbol: 'dai' }, facts).different).toEqual([
      { fact: 'symbol', onChain: 'DAI' },
    ])
  })
})

describe('submitterRecord', () => {
  it('counts a ruling against the requester as lost, and only once resolved', () => {
    expect(
      submitterRecord(
        [{}, {}, {}, {}, {}],
        [
          { resolved: true, disputeOutcome: 'Reject' },
          { resolved: true, disputeOutcome: 'Accept' },
          { resolved: true, disputeOutcome: 'None' },
          { resolved: false, disputeOutcome: 'Reject' },
        ],
        1000,
      ),
    ).toEqual({ requests: 5, capped: false, challenged: 4, lost: 1 })
  })

  it('says when the read stopped at its limit', () => {
    expect(submitterRecord([{}, {}], [], 2).capped).toBe(true)
  })
})
