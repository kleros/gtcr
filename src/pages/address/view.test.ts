import { describe, expect, it, vi } from 'vitest'
import { ZERO_ADDRESS, windowStart } from 'pages/dashboard/data'
import { historySeries } from 'pages/dashboard/view'
import { emptyStats, type AddressStats, type ProfileActivity } from './data'
import type { CurateJury } from './jury'
import {
  actionStatus,
  activeChains,
  bucketAxisLabel,
  bucketLabel,
  chainNames,
  coverage,
  eitherChain,
  formatInt,
  hasStatus,
  inScope,
  isKind,
  jurorBadge,
  jurorTip,
  kindOf,
  listKeyOf,
  listOptions,
  listsNamed,
  openingRange,
  openingScope,
  otherParty,
  parsePage,
  parseScope,
  parseStatus,
  parseView,
  profileRoles,
  rangeBuckets,
  recordOf,
  resultOf,
  scopeChains,
  searchActivities,
  searchTerms,
  statusOptions,
} from './view'

// The wagmi config reads window.location when it loads; these helpers never
// touch a wallet.
vi.mock('config/wagmi', () => ({ wagmiConfig: {} }))

const ETHEREUM = 1
const GNOSIS = 100
const SEPOLIA = 11_155_111
const ME = '0x00000000000000000000000000000000000000e1'
const A = '0x00000000000000000000000000000000000000aa'
const B = '0x00000000000000000000000000000000000000bb'

const DAY = 86_400
// Sunday 22 Nov 2026, 12:00 UTC.
const NOW = Date.UTC(2026, 10, 22, 12) / 1000
const TODAY = Date.UTC(2026, 10, 22) / 1000
const at = (iso: string) => Date.parse(iso) / 1000

/** An accepted submission, unless told otherwise. */
const action = (overrides: Partial<ProfileActivity> = {}): ProfileActivity => ({
  id: 'standard-1',
  chainId: ETHEREUM,
  registryAddress: A,
  registryTitle: 'Tokens',
  registryKind: 'standard',
  kind: 'submission',
  asked: 'submission',
  status: 'Submitted',
  resolved: true,
  timestamp: NOW - 3600,
  href: `/tcr/1/${A}/0x01`,
  ...overrides,
})
const removal = (overrides: Partial<ProfileActivity> = {}) =>
  action({ kind: 'removal', asked: 'removal', ...overrides })
const challenge = (overrides: Partial<ProfileActivity> = {}) =>
  action({
    kind: 'challenge',
    asked: undefined,
    challenged: true,
    disputed: true,
    ...overrides,
  })
const ruled = (disputeOutcome: string) => ({
  disputed: true,
  resolved: true,
  disputeOutcome,
})

const stats = (overrides: Partial<AddressStats> = {}): AddressStats => ({
  ...emptyStats(),
  ...overrides,
})

const ids = (activities: ProfileActivity[]) => activities.map(({ id }) => id)

describe('URL parameters', () => {
  it.each([
    ['show=submission', 'submission'],
    ['show=removal', 'removal'],
    ['show=challenge', 'challenge'],
    ['tab=governed', 'governed'],
    ['tab=governed&show=removal', 'governed'],
    ['tab=activity', 'all'],
    // It was a kind of action once, and is a status now.
    ['show=disputed', 'all'],
    ['show=bogus', 'all'],
    ['', 'all'],
  ])('opens ?%s on %s', (search, view) => {
    expect(parseView(new URLSearchParams(search))).toBe(view)
  })

  it.each([
    ['status=yes', 'yes'],
    ['status=court', 'court'],
    ['status=disputed', 'disputed'],
    ['show=disputed', 'disputed'],
    ['status=bogus', 'any'],
    ['', 'any'],
  ])('narrows ?%s to %s', (search, status) => {
    expect(parseStatus(new URLSearchParams(search))).toBe(status)
  })

  it.each([
    ['4', 4],
    ['4.9', 4],
    ['0', 1],
    ['-1', 1],
    ['x', 1],
    [null, 1],
  ])('reads ?page=%j as page %i', (value, page) => {
    expect(parsePage(value)).toBe(page)
  })

  it.each([
    ['1', ETHEREUM],
    ['100', GNOSIS],
    ['11155111', SEPOLIA],
    ['137', undefined],
    ['all', undefined],
    ['', undefined],
    [null, undefined],
  ])('reads ?chain=%j as %s', (value, scope) => {
    expect(parseScope(value)).toBe(scope)
  })
})

describe('the scope', () => {
  it('covers one chain, or the main networks under All chains', () => {
    expect(inScope(GNOSIS, GNOSIS)).toBe(true)
    expect(inScope(GNOSIS, ETHEREUM)).toBe(false)
    expect(inScope(SEPOLIA, SEPOLIA)).toBe(true)
    expect(scopeChains('all')).toEqual([ETHEREUM, GNOSIS])
    expect(scopeChains(SEPOLIA)).toEqual([SEPOLIA])
  })

  it('opens on the main networks, unless the address is only on a test one', () => {
    const on = (...chainIds: number[]) =>
      chainIds.map((chainId) => ({ chainId, stats: stats({ activity: 1 }) }))
    expect(openingScope(on(SEPOLIA))).toBe(SEPOLIA)
    expect(openingScope(on(SEPOLIA, GNOSIS))).toBe('all')
    expect(openingScope(on(GNOSIS))).toBe('all')
    expect(openingScope([])).toBe('all')
  })
})

describe('how an action ended', () => {
  it.each([
    ['an open request', action({ resolved: false }), 'open'],
    ['a request nobody challenged', action(), 'yes'],
    [
      'a request in court',
      action({ disputed: true, resolved: false }),
      'court',
    ],
    ['a submission the jurors kept', action(ruled('Accept')), 'yes'],
    ['a submission they turned down', action(ruled('Reject')), 'no'],
    ['a removal they turned down', removal(ruled('Reject')), 'no'],
    ['a challenge they agreed with', challenge(ruled('Reject')), 'yes'],
    ['a challenge they did not', challenge(ruled('Accept')), 'no'],
    ['a challenge in court', challenge({ resolved: false }), 'court'],
    ['a case with no ruling', action(ruled('None')), 'none'],
    ['a ruling it cannot read', action(ruled('7')), 'none'],
    [
      'a Stake entry taken back',
      action({ registryKind: 'permanent', withdrawn: true }),
      'back',
    ],
  ] as const)('reads %s as %s', (_name, activity, result) => {
    expect(resultOf(activity)).toBe(result)
  })

  it('reads a self-challenge from the side it is looked at from', () => {
    const own = action({
      challenged: true,
      kind: 'challenge',
      ...ruled('Accept'),
    })
    expect(kindOf(own)).toBe('challenge')
    expect(resultOf(own, 'submission')).toBe('yes')
    expect(resultOf(own, 'challenge')).toBe('no')
    expect(isKind(own, 'submission')).toBe(true)
    expect(isKind(own, 'challenge')).toBe(true)
    expect(isKind(own, 'removal')).toBe(false)
  })

  it('counts each kind with what came of it, leaving out what never happened', () => {
    const activities = [
      action(),
      action({ resolved: false }),
      action(ruled('Reject')),
      action(),
      removal(),
      challenge(ruled('Reject')),
      action({ challenged: true, kind: 'challenge', ...ruled('Accept') }),
    ]
    expect(recordOf(activities, 'submission')).toEqual({
      kind: 'submission',
      total: 5,
      parts: [
        { result: 'yes', count: 3 },
        { result: 'open', count: 1 },
        { result: 'no', count: 1 },
      ],
    })
    expect(recordOf(activities, 'challenge')).toEqual({
      kind: 'challenge',
      total: 2,
      parts: [
        { result: 'yes', count: 1 },
        { result: 'no', count: 1 },
      ],
    })
    expect(recordOf([], 'removal')).toEqual({
      kind: 'removal',
      total: 0,
      parts: [],
    })
  })
})

describe('the filters', () => {
  const actions = [
    action({ id: 's1' }),
    action({ id: 's2', ...ruled('Reject') }),
    removal({ id: 'r1', registryAddress: B, registryTitle: 'Tags' }),
    challenge({ id: 'c1', ...ruled('Reject') }),
    challenge({ id: 'c2', resolved: false }),
  ]

  it('offers only the statuses the actions have, with their counts', () => {
    expect(statusOptions(actions, 'all')).toEqual([
      { value: 'yes', label: 'Accepted, removed or won', count: 3 },
      { value: 'court', label: 'In court', count: 1 },
      { value: 'no', label: 'Rejected', count: 1 },
      { value: 'disputed', label: 'Was ever challenged', count: 3 },
    ])
    expect(statusOptions(actions, 'submission')).toEqual([
      { value: 'yes', label: 'Accepted', count: 1 },
      { value: 'no', label: 'Rejected', count: 1 },
      { value: 'disputed', label: 'Was ever challenged', count: 1 },
    ])
  })

  it('leaves "was ever challenged" out of the challenges, where it is all of them', () => {
    expect(
      statusOptions(actions, 'challenge').map(({ label }) => label),
    ).toEqual(['Won', 'In court'])
  })

  it.each([
    ['any', 'all', ['s1', 's2', 'r1', 'c1', 'c2']],
    ['yes', 'all', ['s1', 'r1', 'c1']],
    ['no', 'all', ['s2']],
    ['disputed', 'all', ['s2', 'c1', 'c2']],
    ['yes', 'challenge', ['c1']],
  ] as const)('narrows to %s under %s', (status, view, left) => {
    expect(
      ids(
        actions.filter(
          (activity) =>
            isKind(activity, view) && hasStatus(activity, status, view),
        ),
      ),
    ).toEqual(left)
  })

  it('offers the lists the actions touch, busiest first, one per chain', () => {
    const lists = listOptions([
      ...actions,
      action({ chainId: GNOSIS }),
      action({ chainId: GNOSIS }),
    ])
    expect(lists).toEqual([
      { key: `1:${A}`, chainId: ETHEREUM, title: 'Tokens', count: 4 },
      { key: `100:${A}`, chainId: GNOSIS, title: 'Tokens', count: 2 },
      { key: `1:${B}`, chainId: ETHEREUM, title: 'Tags', count: 1 },
    ])
    expect(listKeyOf(actions[2])).toBe(`1:${B}`)
    // The indexer's half of a search: which lists a word names, per chain.
    expect(listsNamed(lists, 'token', GNOSIS)).toEqual([A])
    expect(listsNamed(lists, 'tags', GNOSIS)).toEqual([])
  })
})

describe('the search', () => {
  const searched = [
    action({
      id: 'binance',
      entry: {
        name: { text: 'Binance · Hot Wallet 34' },
        address: {
          text: '0x3f5c…e5a6',
          value: '0x3f5c000000000000000000000000000000e5a6',
          network: 'Polygon',
        },
        fields: ['Project: Binance'],
      },
    }),
    challenge({
      id: 'pnk',
      chainId: GNOSIS,
      disputeID: '12',
      registryTitle: 'Address Tags',
      registryAddress: B,
      entry: { fields: ['Symbol: PNK'] },
      secondaryActor: '0x00000000000000000000000000000000000000c0',
    }),
    action({
      id: 'test',
      chainId: SEPOLIA,
      itemID: '0xfeed',
      registryTitle: 'Practice',
    }),
  ]

  it.each([
    ['binance wallet', ['binance']],
    ['HOT', ['binance']],
    ['polygon', ['binance']],
    // The middle of an address, which its short form leaves out.
    ['0x3f5c000000', ['binance']],
    ['binance tags', []],
    ['case 12', ['pnk']],
    ['gnosis', ['pnk']],
    ['pnk', ['pnk']],
    ['address tags', ['pnk']],
    [B.slice(-6), ['pnk']],
    ['0000c0', ['pnk']],
    ['0xfeed', ['test']],
    ['sepolia', ['test']],
    ['tokens', ['binance']],
    // In an address by chance, and in no name: two characters say nothing.
    ['aa', []],
    ['34', ['binance']],
    ['0x3f', ['binance']],
    // The profile's own address is in every row of it.
    [ME, []],
  ])('finds %j: every word must match', (query, found) => {
    expect(ids(searchActivities(searched, ME, query))).toEqual(found)
  })

  it('adds what the indexer found among the entries not read yet', () => {
    expect(
      ids(searchActivities(searched, ME, 'usdc', new Set(['test']))),
    ).toEqual(['test'])
  })

  it('returns every action for an empty query', () => {
    expect(searchActivities(searched, ME, '   ')).toBe(searched)
    expect(searchTerms('  Hot   Wallet ')).toEqual(['hot', 'wallet'])
  })
})

describe('a row’s status', () => {
  it.each([
    ['a submission kept', action(), 'registered', 'Accepted'],
    ['a removal done', removal(), 'registered', 'Removed'],
    ['a submission refused', action(ruled('Reject')), 'off', 'Rejected'],
    ['a removal refused', removal(ruled('Reject')), 'off', 'Removal refused'],
    [
      'a removal in court',
      removal({ disputed: true, resolved: false }),
      'contested',
      'Removal in court',
    ],
    [
      'a challenge won',
      challenge(ruled('Reject')),
      'registered',
      'Challenge won',
    ],
    ['a challenge lost', challenge(ruled('Accept')), 'off', 'Challenge lost'],
    ['a case with no ruling', action(ruled('None')), 'neutral', 'No ruling'],
    [
      'a Stake entry still there',
      action({ registryKind: 'permanent' }),
      'registered',
      'Staked',
    ],
    [
      'a Stake entry a ruling kept',
      action({ registryKind: 'permanent', ...ruled('Accept') }),
      'registered',
      'Accepted',
    ],
    [
      'a Stake entry taken back',
      action({ registryKind: 'permanent', withdrawn: true }),
      'neutral',
      'Withdrawn',
    ],
  ] as const)('calls %s by its outcome', (_name, activity, tone, label) => {
    expect(actionStatus(activity)).toEqual({ tone, label })
  })

  it('counts an open request down to the end of its challenge period', () => {
    const open = removal({ resolved: false })
    expect(actionStatus(open, 'all', NOW, NOW + DAY)).toMatchObject({
      tone: 'window',
      label: 'Removal requested',
      deadline: NOW + DAY,
      deadlineVerb: 'to challenge',
    })
    // The period not read yet: open, with no time claimed.
    expect(actionStatus(open, 'all', NOW)).toEqual({
      tone: 'window',
      label: 'Removal requested',
      detail: 'open to challenge',
    })
  })

  it('says when a period is over and only the execution is left', () => {
    expect(
      actionStatus(action({ resolved: false }), 'all', NOW, NOW - 1),
    ).toEqual({
      tone: 'neutral',
      label: 'Ready to execute',
      detail: 'unchallenged submission',
    })
  })
})

describe('otherParty', () => {
  it.each([
    ['the challenger of my request', { actor: ME, secondaryActor: B }, B],
    ['the requester I challenged', { actor: A, secondaryActor: ME }, A],
    [
      'nobody when the other side is the zero address',
      { actor: ME, secondaryActor: ZERO_ADDRESS },
      undefined,
    ],
    ['nobody when the data names none', { actor: ME }, undefined],
  ])('names %s', (_name, parties, other) => {
    expect(otherParty(action(parties), ME)).toBe(other)
  })
})

describe('coverage', () => {
  it('spans the dated actions only', () => {
    const actions = [
      action({ timestamp: 0 }),
      action({ timestamp: 500 }),
      action({ timestamp: 100 }),
      action({ timestamp: -5 }),
    ]
    expect(coverage(actions)).toEqual({ oldest: 100, newest: 500 })
    expect(coverage([action({ timestamp: 0 })])).toBeUndefined()
    expect(coverage([])).toBeUndefined()
  })
})

describe('activeChains', () => {
  it('lists the chains the address acted or governs on, busiest first', () => {
    const chains = activeChains({
      [ETHEREUM]: stats({ activity: 3 }),
      [GNOSIS]: stats({ governedLists: 1 }),
      [SEPOLIA]: stats({ activity: 9 }),
      137: stats(),
    })
    expect(chains.map(({ chainId }) => chainId)).toEqual([
      SEPOLIA,
      ETHEREUM,
      GNOSIS,
    ])
    expect(activeChains(undefined)).toEqual([])
  })
})

describe('chain names', () => {
  it.each([
    [[ETHEREUM], 'Ethereum'],
    [[ETHEREUM, GNOSIS], 'Ethereum and Gnosis'],
    // No serial comma, as Browse and the dashboard write lists.
    [[ETHEREUM, GNOSIS, SEPOLIA], 'Ethereum, Gnosis and Sepolia'],
    [[137], 'Chain 137'],
  ])('names %j “%s”', (chainIds, text) => {
    expect(chainNames(chainIds)).toBe(text)
  })

  it('says “or” after a negative', () => {
    expect(eitherChain([ETHEREUM, GNOSIS])).toBe('Ethereum or Gnosis')
  })

  it('groups a figure’s thousands', () => {
    expect(formatInt(10_000)).toBe('10,000')
    expect(formatInt(2.6)).toBe('3')
  })
})

describe('Juror on Curate', () => {
  const jury: CurateJury = {
    chains: {
      [ETHEREUM]: { seats: 3, cases: 2, votes: 2, voting: 1, capped: false },
      [GNOSIS]: {
        seats: 5,
        cases: 4,
        votes: undefined,
        voting: 0,
        capped: true,
      },
      [SEPOLIA]: { seats: 50, cases: 9, votes: 40, voting: 0, capped: false },
    },
    unreadChains: [],
  }

  it('adds the mainnets under All chains, never Sepolia’s practice seats', () => {
    expect(jurorBadge(jury, 'all', false)).toEqual({
      state: 'ready',
      seats: 8,
      cases: 6,
      votes: undefined,
      voting: 1,
      unread: [],
      capped: [GNOSIS],
      votesUnread: [GNOSIS],
    })
  })

  it('shows Sepolia’s own seats when it is picked', () => {
    expect(jurorBadge(jury, SEPOLIA, false)).toMatchObject({
      state: 'ready',
      seats: 50,
      cases: 9,
      votes: 40,
    })
  })

  it('counts the votes when every chain’s could be read', () => {
    expect(jurorBadge(jury, ETHEREUM, false)).toMatchObject({
      seats: 3,
      votes: 2,
      votesUnread: [],
      capped: [],
    })
  })

  it('names a chain that was not read rather than count it as zero', () => {
    const partial: CurateJury = {
      chains: { [ETHEREUM]: jury.chains[ETHEREUM] },
      unreadChains: [GNOSIS],
    }
    expect(jurorBadge(partial, 'all', false)).toMatchObject({
      state: 'ready',
      seats: 3,
      unread: [GNOSIS],
    })
  })

  it('is unavailable, never 0, when nothing in the scope was read', () => {
    const none: CurateJury = { chains: {}, unreadChains: [ETHEREUM, GNOSIS] }
    expect(jurorBadge(none, 'all', false)).toMatchObject({
      state: 'unavailable',
      unread: [ETHEREUM, GNOSIS],
    })
    expect(jurorBadge(undefined, 'all', false).state).toBe('unavailable')
    expect(jurorBadge(undefined, 'all', true).state).toBe('loading')
  })

  it('explains itself in one sentence, adding the cap only where it bit', () => {
    expect(jurorTip(jurorBadge(jury, ETHEREUM, false))).toBe(
      'Seats and votes as a Kleros juror in Curate disputes, Classic lists included.',
    )
    expect(jurorTip(jurorBadge(jury, 'all', false))).toBe(
      'Seats and votes as a Kleros juror in Curate disputes, Classic lists included. On Gnosis the read stops at 10,000 seats.',
    )
  })
})

describe('profileRoles', () => {
  it.each([
    [
      { acted: true, governs: true, judges: true },
      ['Curator', 'Governor', 'Juror'],
    ],
    [{ acted: false, governs: false, judges: true }, ['Juror']],
    [{ acted: true, governs: false, judges: true }, ['Curator', 'Juror']],
    [{ acted: false, governs: false, judges: false }, []],
  ])('names %j as %j', (roles, names) => {
    expect(profileRoles(roles)).toEqual(names)
  })
})

describe('activity over time', () => {
  const sum = (values: number[]) => values.reduce((total, n) => total + n, 0)

  it.each([
    ['day', '8 Oct 2026', '8 Oct'],
    ['week', 'Week of 8 Oct 2026', '8 Oct'],
    ['month', 'Oct 2026', 'Oct 2026'],
  ] as const)('labels a %s “%s”, “%s” on the axis', (unit, label, axis) => {
    const start = at('2026-10-08T00:00:00Z')
    expect(bucketLabel(start, unit)).toBe(label)
    expect(bucketAxisLabel(start, unit)).toBe(axis)
  })

  it('draws 30 UTC days, today so far included, from the dashboard’s window start', () => {
    const buckets = rangeBuckets([action()], '30d', NOW)
    expect(buckets?.unit).toBe('day')
    expect(buckets?.starts).toHaveLength(30)
    expect(buckets?.starts.at(-1)).toBe(TODAY)
    expect(buckets?.starts[0]).toBe(TODAY - 29 * DAY)
    expect(buckets?.starts[0]).toBe(windowStart(NOW))
  })

  it.each([
    ['6m', 'week', 26],
    ['1y', 'week', 52],
    ['3y', 'month', 36],
  ] as const)(
    'counts %s in the same %ss as the dashboard’s chart',
    (range, unit, count) => {
      const buckets = rangeBuckets([action()], range, NOW)
      expect(buckets?.unit).toBe(unit)
      expect(buckets?.starts).toHaveLength(count)
      expect(buckets?.starts).toEqual(historySeries([], range, NOW).starts)
    },
  )

  it('counts requests and challenges in the bucket they were made in', () => {
    const buckets = rangeBuckets(
      [
        action({ timestamp: at('2026-11-22T00:00:00Z') }),
        removal({ timestamp: at('2026-11-22T11:00:00Z') }),
        challenge({ timestamp: at('2026-11-21T23:59:59Z') }),
        // Before the window, and one the data has no date for.
        action({ timestamp: at('2026-10-01T00:00:00Z') }),
        action({ timestamp: 0 }),
      ],
      '30d',
      NOW,
    )
    expect(buckets?.requests.at(-1)).toBe(2)
    expect(buckets?.challenges.at(-2)).toBe(1)
    expect(sum(buckets?.requests ?? [])).toBe(2)
    expect(sum(buckets?.challenges ?? [])).toBe(1)
  })

  it('draws zeros when the range holds none of its actions, and nothing without a dated one', () => {
    const old = [action({ timestamp: at('2020-01-01T00:00:00Z') })]
    expect(sum(rangeBuckets(old, '3y', NOW)?.requests ?? [1])).toBe(0)
    expect(rangeBuckets([action({ timestamp: 0 })], '3y', NOW)).toBeUndefined()
    expect(rangeBuckets([], '3y', NOW)).toBeUndefined()
  })

  it.each([
    ['2026-11-20T00:00:00Z', '30d'],
    ['2026-10-01T00:00:00Z', '6m'],
    ['2026-01-10T00:00:00Z', '1y'],
    ['2024-06-01T00:00:00Z', '3y'],
    // Longer than the longest: the longest.
    ['2021-01-01T00:00:00Z', '3y'],
  ])('opens a history that starts on %s at %s', (first, range) => {
    expect(
      openingRange([action(), action({ timestamp: at(first) })], NOW),
    ).toBe(range)
  })

  it('opens an address with no action on the longest range', () => {
    expect(openingRange([], NOW)).toBe('3y')
  })
})
