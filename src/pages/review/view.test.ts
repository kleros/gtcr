import { describe, expect, it } from 'vitest'
import { listKey, toOpenEntry, type OpenEntry, type RawOpenEntry } from './data'
import {
  bountiesByChain,
  countLists,
  entryKey,
  matchesSearch,
  nextUnchecked,
  parseEntryKey,
  reviewRows,
  sortRows,
} from './view'

const NOW = 1_795_600_000
const TAGS = `0x${'a'.repeat(40)}`
const TOKENS = `0x${'b'.repeat(40)}`
const SUBMITTER = `0x${'5'.repeat(40)}`
const id = (n: number) => `0x${String(n).padStart(64, '0')}`

const raw = (n: number, changes: Partial<RawOpenEntry> = {}): RawOpenEntry => ({
  id: `${id(n)}@${TAGS}-0`,
  chainId: 100,
  registry_id: TAGS,
  requestType: 'RegistrationRequested',
  requester: SUBMITTER,
  deposit: '30000000000000000000',
  submissionTime: String(NOW - 1_000 * n),
  item: {
    itemID: id(n),
    props: [
      {
        label: 'Contract Address',
        value: `eip155:10:0x${String(n).padStart(40, '1')}`,
        itemType: 'rich address',
        isIdentifier: true,
      },
      {
        label: 'Public Name Tag',
        value: `Router ${n}`,
        itemType: 'text',
        isIdentifier: true,
      },
    ],
  },
  ...changes,
})
const entry = (n: number, changes?: Partial<RawOpenEntry>) =>
  toOpenEntry(raw(n, changes)) as OpenEntry

describe('toOpenEntry', () => {
  it('names the entry, its fields and its page', () => {
    const open = entry(7)
    expect(open).toMatchObject({
      id: `standard-${id(7)}@${TAGS}-0`,
      chainId: 100,
      registry: TAGS,
      itemID: id(7),
      removal: false,
      requester: SUBMITTER,
      deposit: '30000000000000000000',
      submittedAt: NOW - 7_000,
      href: `/tcr/100/${TAGS}/${id(7)}`,
    })
    expect(open.line?.name?.text).toBe('Router 7')
    expect(open.fields.map((field) => field.label)).toEqual([
      'Contract Address',
      'Public Name Tag',
    ])
  })

  it('takes a reason only from the requester themselves', () => {
    const evidence = (party: string) => ({
      requestType: 'ClearingRequested',
      evidenceGroup: {
        evidences: [
          { party, title: 'Wrong tag ', description: 'It is a proxy.' },
        ],
      },
    })
    expect(entry(1, evidence(SUBMITTER.toUpperCase())).statement).toEqual({
      title: 'Wrong tag',
      text: 'It is a proxy.',
      file: undefined,
    })
    expect(entry(1, evidence(`0x${'9'.repeat(40)}`)).statement).toBeUndefined()
    expect(entry(1).statement).toBeUndefined()
  })

  it('leaves out a row with no list', () => {
    expect(toOpenEntry(raw(1, { registry_id: '' }))).toBeUndefined()
  })
})

describe('entry keys', () => {
  it('reads back what it writes, and nothing else', () => {
    const key = entryKey(entry(3))
    expect(parseEntryKey(key)).toEqual({
      chainId: 100,
      registry: TAGS,
      itemID: id(3),
    })
    for (const other of [
      null,
      '',
      'https://example.com',
      `100/${TAGS}`,
      `100/${TAGS}/0x12`,
      `${key}/more`,
    ])
      expect(parseEntryKey(other)).toBeUndefined()
  })
})

describe('reviewRows', () => {
  const periods = new Map([[listKey(100, TAGS), 5_000]])

  it('keeps what a challenge can still reach, its last second included', () => {
    const rows = reviewRows([entry(4), entry(5), entry(6)], periods, NOW)
    expect(rows.map((row) => [row.entry.itemID, row.end])).toEqual([
      [id(4), NOW + 1_000],
      [id(5), NOW],
    ])
  })

  it('keeps the requests of a list whose period is not known, undated', () => {
    const other = entry(9, { registry_id: TOKENS })
    expect(reviewRows([other], periods, NOW)).toMatchObject([
      { end: undefined },
    ])
    expect(reviewRows([other], undefined, NOW)).toHaveLength(1)
  })
})

describe('the order', () => {
  const rows = reviewRows(
    [entry(1), entry(2, { registry_id: TOKENS }), entry(3)],
    new Map([[listKey(100, TAGS), 5_000]]),
    NOW,
  )
  const order = (sort: 'closing' | 'newest') =>
    sortRows(rows, sort).map((row) => row.entry.itemID)

  it('closes soonest first, with what has no deadline last', () => {
    expect(order('closing')).toEqual([id(3), id(1), id(2)])
  })

  it('or puts the newest first', () => {
    expect(order('newest')).toEqual([id(1), id(2), id(3)])
  })
})

describe('matchesSearch', () => {
  it('finds any part of any value, the ID and the submitter', () => {
    const open = entry(42)
    for (const query of ['router 42', 'ROUTER', '11142', '0x5555', id(42), ''])
      expect(matchesSearch(open, query), query).toBe(true)
    expect(matchesSearch(open, 'uniswap')).toBe(false)
  })

  it('finds a network by its name', () => {
    expect(matchesSearch(entry(1), 'optimism')).toBe(true)
  })
})

describe('what the page adds up', () => {
  const rows = reviewRows(
    [
      entry(1),
      entry(2),
      entry(3, { registry_id: TOKENS }),
      entry(4, { chainId: 1, deposit: '50' }),
      entry(5, { chainId: 1, deposit: 'not a number' }),
    ],
    undefined,
    NOW,
  )

  it('counts each list, most first, and leaves out the empty ones', () => {
    const list = (chainId: number, registry: string) => ({
      key: listKey(chainId, registry),
      chainId,
      registry,
    })
    expect(
      countLists(rows, [
        list(100, TOKENS),
        list(100, TAGS),
        list(1, TAGS),
        list(1, TOKENS),
      ]).map(({ key, count }) => [key, count]),
    ).toEqual([
      [`100:${TAGS}`, 2],
      [`1:${TAGS}`, 2],
      [`100:${TOKENS}`, 1],
    ])
  })

  it('adds the bounties per chain, past a malformed one', () => {
    expect(bountiesByChain(rows)).toEqual([
      [100, 90n * 10n ** 18n],
      [1, 50n],
    ])
  })
})

describe('nextUnchecked', () => {
  const rows = reviewRows([entry(1), entry(2), entry(3)], undefined, NOW)
  const next = (from: number, ...checked: number[]) =>
    nextUnchecked(rows, rows[from - 1].key, (row) =>
      checked.some((n) => row.entry.itemID === id(n)),
    )?.entry.itemID

  it('goes on down the queue, past what was checked', () => {
    expect(next(1)).toBe(id(2))
    expect(next(1, 2)).toBe(id(3))
  })

  it('starts again from the top, and stops when all are checked', () => {
    expect(next(3)).toBe(id(1))
    expect(next(3, 1, 2)).toBeUndefined()
  })
})
