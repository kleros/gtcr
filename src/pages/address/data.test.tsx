import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ZERO_ADDRESS } from 'pages/dashboard/data'
import type { DashboardRegistry } from 'pages/dashboard/types'

const { request } = vi.hoisted(() => ({ request: vi.fn() }))
vi.mock('utils/indexer-request', () => ({ request }))
vi.mock('config/wagmi', () => ({ wagmiConfig: {} }))
vi.mock('config/tcr-addresses', async (importOriginal) => ({
  ...(await importOriginal<typeof import('config/tcr-addresses')>()),
  subgraphUrl: {
    1: 'https://standard.test/1',
    100: 'https://standard.test/100',
    11155111: 'https://standard.test/11155111',
  },
  // Ethereum has no Stake indexer: nothing to read there, and no failure.
  subgraphUrlPermanent: {
    100: 'https://stake.test/100',
    11155111: 'https://stake.test/11155111',
  },
}))

import {
  NAMED_AT_FIRST,
  SEARCH_LIMIT,
  buildBadges,
  emptyStats,
  entryKey,
  fetchAddressProfileData,
  readEntryLines,
  searchHistory,
  type ProfileActivity,
} from './data'

const ME = '0x00000000000000000000000000000000000000e1'
const OTHER = '0x00000000000000000000000000000000000000c0'
const TOKENS = '0x00000000000000000000000000000000000000aa'
const STAKED = '0x00000000000000000000000000000000000000bb'
const T = 1_790_000_000

type Asked = {
  url: string
  document: string
  variables: Record<string, any>
}

/** What each indexer holds; a `null` answer is one that never came. */
type World = {
  requests?: Record<number, object[] | null>
  stake?: Record<number, { submissions?: object[]; challenges?: object[] }>
  names?: (ids: string[], url: string) => object[]
  /** Pages of one chain's requests that fail, by number. */
  failing?: number[]
}
let world: World = {}
const asked = (name: string) =>
  request.mock.calls
    .map(([call]) => call as Asked)
    .filter((call) => call.document.includes(`query ${name}`))

beforeEach(() => {
  world = {}
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  request.mockImplementation(async (call: Asked) => {
    const { url, document, variables } = call
    const chainId = Number(url.split('/').pop())
    if (document.includes('query EnvioProfile')) {
      const rows = world.requests?.[chainId]
      const page = variables.offset / variables.limit
      if (rows === null || world.failing?.includes(page))
        throw new Error('no answer')
      return {
        standardRequests: (rows ?? []).slice(
          variables.offset,
          variables.offset + variables.limit,
        ),
      }
    }
    if (document.includes('query PermanentProfile'))
      return { submissions: [], challenges: [], ...world.stake?.[chainId] }
    const named = world.names?.(variables.ids, url) ?? []
    return document.includes('query StakeEntryNames')
      ? { items: named }
      : { LItem: named }
  })
})

const registry = (
  overrides: Partial<DashboardRegistry> = {},
): DashboardRegistry =>
  ({
    id: `100:${TOKENS}`,
    address: TOKENS,
    chainId: 100,
    kind: 'standard',
    title: 'Kleros Tokens',
    ...overrides,
  }) as DashboardRegistry
const indexOf =
  (...registries: DashboardRegistry[]) =>
  async () => ({ registries, missingChains: [] })

let serial = 0
/** An accepted submission by ME, as the Standard indexer answers it. */
const row = (overrides: object = {}) => {
  serial += 1
  const item = `0x${serial.toString(16).padStart(4, '0')}`
  return {
    id: `${item}@${TOKENS}-0`,
    chainId: 100,
    registry_id: TOKENS,
    requestType: 'RegistrationRequested',
    requester: ME,
    challenger: ZERO_ADDRESS,
    disputeID: 0,
    disputed: false,
    resolved: true,
    disputeOutcome: null,
    submissionTime: T - serial,
    challengeTime: null,
    resolutionTime: T,
    registry: { title: 'Kleros Tokens' },
    ...overrides,
  }
}
const read = (...registries: DashboardRegistry[]) =>
  fetchAddressProfileData(ME, indexOf(...registries))

describe('what an address did', () => {
  it('counts what it asked for and what it challenged, on every chain', async () => {
    world.requests = {
      1: [row({ chainId: 1 })],
      100: [
        row(),
        row({ requestType: 'ClearingRequested' }),
        row({ requester: OTHER, challenger: ME, disputed: true }),
        // Its own request, challenged by itself: one action on both sides.
        row({ challenger: ME, disputed: true }),
        // Matched through the challenger field, which an unchallenged
        // request leaves at zero: nobody's action.
        row({ requester: OTHER }),
      ],
    }
    const { stats, chainBreakdown, activities } = await read()
    expect(stats).toEqual({
      submissions: 3,
      removals: 1,
      challenges: 2,
      governedLists: 0,
      activity: 5,
    })
    expect(chainBreakdown[1].activity).toBe(1)
    expect(chainBreakdown[100].activity).toBe(4)
    expect(activities).toHaveLength(5)
  })

  it('keeps how each request ended, and dates a challenge by the challenge', async () => {
    world.requests = {
      100: [
        row({
          requester: OTHER,
          challenger: ME,
          disputed: true,
          disputeID: 0,
          disputeOutcome: 'Reject',
          submissionTime: T,
          challengeTime: T + 50,
        }),
        row({ resolved: false, submissionTime: T + 10 }),
      ],
    }
    const [challenged, open] = (await read()).activities
    expect(challenged).toMatchObject({
      kind: 'challenge',
      asked: undefined,
      challenged: true,
      actor: OTHER,
      secondaryActor: ME,
      // Case 0 is a case.
      disputeID: '0',
      disputeOutcome: 'Reject',
      resolved: true,
      timestamp: T + 50,
      requestedAt: T,
    })
    expect(open).toMatchObject({
      asked: 'submission',
      challenged: false,
      disputeID: undefined,
      resolved: false,
      timestamp: T + 10,
      requestedAt: T + 10,
    })
  })

  it('tells a Stake entry taken back from one a ruling ended', async () => {
    const item = (
      itemID: string,
      status: string,
      challenges: object[] = [],
    ) => ({
      itemID,
      status,
      registry: { id: STAKED },
      challenges,
    })
    const ruled = {
      challenger: OTHER,
      disputeID: 7,
      disputeOutcome: 'Reject',
      resolutionTime: T + 9,
    }
    world.stake = {
      100: {
        submissions: [
          ['stands', null, item('0x01', 'Submitted')],
          ['back', T + 5, item('0x02', 'Absent', [ruled])],
          ['lost', T + 9, item('0x03', 'Absent', [ruled])],
          [
            'court',
            null,
            item('0x04', 'Disputed', [
              { challenger: OTHER, disputeID: 8, disputeOutcome: null },
            ]),
          ],
        ].map(([id, finishedAt, entry], index) => ({
          id,
          createdAt: T - index,
          submitter: ME,
          finishedAt,
          item: entry,
        })),
        challenges: [
          {
            id: 'c1',
            createdAt: T - 10,
            challenger: ME,
            disputeID: 9,
            disputeOutcome: null,
            item: { itemID: '0x05', registry: { id: STAKED } },
          },
        ],
      },
    }
    const { activities, stats } = await read(
      registry({
        id: `100:${STAKED}`,
        address: STAKED,
        kind: 'permanent',
        title: 'Telegram Chads',
        logoURI: '/ipfs/logo',
        trustStatus: 'verified',
      }),
    )
    expect(
      activities.map(({ withdrawn, disputed, resolved, disputeID }) => ({
        withdrawn,
        disputed,
        resolved,
        disputeID,
      })),
    ).toEqual([
      { withdrawn: false, disputed: false, resolved: true },
      { withdrawn: true, disputed: false, resolved: true },
      { withdrawn: false, disputed: true, resolved: true, disputeID: '7' },
      { withdrawn: false, disputed: true, resolved: false, disputeID: '8' },
      { disputed: true, resolved: false, disputeID: '9' },
    ])
    expect(activities[2]).toMatchObject({
      disputeOutcome: 'Reject',
      secondaryActor: OTHER,
    })
    expect(stats).toMatchObject({ submissions: 4, challenges: 1, activity: 5 })
    // The Stake indexer has no list titles: the registry index names them.
    expect(activities[0]).toMatchObject({
      registryTitle: 'Telegram Chads',
      registryLogo: '/ipfs/logo',
      registryVerified: true,
    })
  })

  it('earns no badge level from practice on the test network', async () => {
    world.requests = {
      11155111: Array.from({ length: 30 }, () => row({ chainId: 11155111 })),
    }
    const { badges, stats, chainBreakdown } = await read()
    expect(stats.submissions).toBe(30)
    expect(badges.find(({ id }) => id === 'librarian')).toMatchObject({
      count: 0,
      earned: false,
    })
    expect(
      buildBadges(chainBreakdown[11155111]).find(({ id }) => id === 'librarian')
        ?.earned,
    ).toBe(true)
    expect(buildBadges(emptyStats()).every((badge) => !badge.earned)).toBe(true)
  })
})

describe('a read that falls short', () => {
  it('names a chain that did not answer, never one with no indexer', async () => {
    world.requests = { 1: null, 100: [row()] }
    const { failedChains, cappedChains, stats } = await read()
    expect(failedChains).toEqual([1])
    expect(cappedChains).toEqual([])
    expect(stats.submissions).toBe(1)
  })

  it('reads page after page, each request once', async () => {
    const rows = Array.from({ length: 2_300 }, () => row())
    // A request that moved across a page boundary while the pages were read.
    rows[1_000] = rows[999]
    world.requests = { 100: rows }
    const { stats, cappedChains } = await read()
    expect(stats.submissions).toBe(2_299)
    expect(cappedChains).toEqual([])
  })

  it('calls the figures a lower bound when a later page fails', async () => {
    world.requests = { 100: Array.from({ length: 2_300 }, () => row()) }
    world.failing = [2]
    const { stats, cappedChains, failedChains } = await read()
    expect(stats.submissions).toBe(2_000)
    expect(cappedChains).toEqual([100])
    expect(failedChains).toEqual([])
  })
})

describe('the entries’ names', () => {
  const prop = (label: string, value: string, more: object = {}) => ({
    label,
    value,
    isIdentifier: true,
    ...more,
  })

  it('names the first pages with the profile and leaves the rest for later', async () => {
    world.requests = {
      100: Array.from({ length: NAMED_AT_FIRST + 20 }, () => row()),
    }
    world.names = (ids) =>
      ids.map((id) => ({
        id,
        props: [prop('Name', `Token ${id.slice(0, 6)}`, { itemType: 'text' })],
      }))
    const { activities } = await read()
    const [call, ...more] = asked('EntryNames')
    expect(more).toEqual([])
    expect(call.variables.ids).toHaveLength(NAMED_AT_FIRST)
    expect(activities[0].entry?.name?.text).toMatch(/^Token 0x/)
    expect(activities[NAMED_AT_FIRST].entry).toBeUndefined()
  })

  const activity = (overrides: Partial<ProfileActivity>): ProfileActivity => ({
    id: 'one',
    chainId: 100,
    registryAddress: TOKENS,
    registryTitle: 'Tokens',
    registryKind: 'standard',
    itemID: '0xAB',
    kind: 'submission',
    status: 'Submitted',
    timestamp: T,
    href: '',
    ...overrides,
  })

  it('asks each indexer once, whatever case the entry’s id is in', async () => {
    world.names = (ids, url) =>
      ids.map((id) =>
        url.includes('stake')
          ? {
              id,
              metadata: {
                props: [prop('Handle', '@kleros', { type: 'text' })],
              },
            }
          : { id, props: [prop('Name', 'USD Coin', { itemType: 'text' })] },
      )
    const standard = activity({})
    const stake = activity({
      registryKind: 'permanent',
      registryAddress: STAKED,
    })
    const lines = await readEntryLines(
      [standard, activity({ id: 'again', itemID: '0xab' }), stake],
      [],
    )
    expect(asked('EntryNames')[0].variables.ids).toEqual([`0xab@${TOKENS}`])
    expect(lines.get(entryKey(standard))?.name?.text).toBe('USD Coin')
    expect(lines.get(entryKey(stake))?.name?.text).toBe('@kleros')
  })

  it('leaves out an entry it could not read, and keeps one that says nothing', async () => {
    world.names = (ids) => [{ id: ids[0], props: [] }]
    const nameless = activity({})
    const unread = activity({ itemID: '0xCD' })
    const lines = await readEntryLines([nameless, unread], [])
    expect(lines.get(entryKey(nameless))).toEqual({})
    expect(lines.has(entryKey(unread))).toBe(false)
  })

  it('calls an entry that is a list by that list’s title, on its own chain only', async () => {
    const listed = '0x00000000000000000000000000000000000000dd'
    const itemType = 'GTCR address'
    world.names = (ids) =>
      ids.map((id) => ({ id, props: [prop('Address', listed, { itemType })] }))
    const entry = activity({})
    const nameOn = async (chainId: number, title: string) =>
      (
        await readEntryLines(
          [entry],
          [registry({ address: listed, chainId, title })],
        )
      ).get(entryKey(entry))?.name?.list
    expect(await nameOn(100, 'Address Tags')).toBe('Address Tags')
    expect(await nameOn(1, 'Address Tags')).toBeUndefined()
    expect(await nameOn(100, 'List 0x0000…00dd')).toBeUndefined()
  })
})

describe('the search of the whole history', () => {
  const answers = (rows: Record<number, object[] | null>) =>
    request.mockImplementation(async ({ url }: Asked) => {
      const found = rows[Number(url.split('/').pop())]
      if (!found) throw new Error('no answer')
      return { LRequest: found }
    })

  it('asks for the entries that hold every word, or whose list does', async () => {
    answers({ 100: [{ id: '0x01@list-0', chainId: 100 }] })
    const found = await searchHistory(ME, ['usdc', '50%'], [100], (term) =>
      term === 'usdc' ? [TOKENS] : [],
    )
    expect(asked('SearchOwnRequests')[0].variables.where).toEqual({
      chainId: { _eq: 100 },
      _and: [
        { _or: [{ requester: { _eq: ME } }, { challenger: { _eq: ME } }] },
        {
          _or: [
            { item: { keywords: { _ilike: '%usdc%' } } },
            { registry_id: { _in: [TOKENS] } },
          ],
        },
        // A percent sign is a character here, not a wildcard.
        { item: { keywords: { _ilike: '%50\\%%' } } },
      ],
    })
    // The same ids the page gives its rows.
    expect([...found.ids]).toEqual(['profile-standard-100-0x01@list-0'])
    expect(found).toMatchObject({ capped: [], failed: [] })
  })

  it('says where it stopped short and where nobody answered', async () => {
    answers({
      1: null,
      100: Array.from({ length: SEARCH_LIMIT }, (_, index) => ({
        id: String(index),
        chainId: 100,
      })),
    })
    const found = await searchHistory(ME, ['a'], [1, 100], () => [])
    expect(found.ids.size).toBe(SEARCH_LIMIT)
    expect(found.capped).toEqual([100])
    expect(found.failed).toEqual([1])
  })
})
