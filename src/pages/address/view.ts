import type { EntryStatusView } from 'components/curate/entry-status'
import type { StatusTone } from 'components/curate/primitives'
import { ZERO_ADDRESS } from 'pages/dashboard/data'
import { TESTNET_CHAIN_IDS, type ChartRange } from 'pages/dashboard/view'
import {
  SUPPORTED_CHAIN_IDS,
  chainName,
  type AddressStats,
  type ProfileActivity,
} from './data'
import { JURY_SEAT_LIMIT, type CurateJury } from './jury'

/*
 * Pure helpers for the curator profile: which actions a view shows, how each
 * one ended for the address, its record, its activity over time, the chains
 * it is active on and the juror figures for a scope. Everything derives from
 * the data layer.
 */

export const PAGE_SIZE = 20
/** Actions to a page on a phone, where twenty ran several screens long. */
export const PHONE_PAGE_SIZE = 10

/* ---------- What the address did ---------- */

/** What the address can do to a list; each is a column of its record. */
export type ActionKind = 'submission' | 'removal' | 'challenge'
export const ACTION_KINDS: ActionKind[] = ['submission', 'removal', 'challenge']

/** The page's views, as its tabs: every action, one kind, or the lists it governs. */
export type ProfileView = 'all' | ActionKind | 'governed'

/**
 * The view an address opens on: ?tab=governed for the lists, ?show= for a
 * kind of action. "disputed" was a kind once; it is a status now.
 */
export const parseView = (params: URLSearchParams): ProfileView => {
  if (params.get('tab') === 'governed') return 'governed'
  const show = params.get('show')
  return ACTION_KINDS.find((kind) => kind === show) ?? 'all'
}

export const isKind = (
  activity: ProfileActivity,
  kind: 'all' | ActionKind,
): boolean =>
  kind === 'all' ||
  (kind === 'challenge' ? !!activity.challenged : activity.asked === kind)

/* ---------- How it ended ---------- */

/**
 * How an action stands for the address that took it: open while nobody has
 * challenged it, in court while its dispute runs, and then its way ("yes"),
 * against it ("no") or without a ruling. A Stake entry can also be taken back
 * by its submitter.
 */
export type ActionResult = 'yes' | 'open' | 'court' | 'no' | 'none' | 'back'

/** In the order a record shows them. */
export const RESULTS: ActionResult[] = [
  'yes',
  'open',
  'court',
  'no',
  'none',
  'back',
]

/** Which side of the request the reader is looking at it from. */
export const kindOf = (activity: ProfileActivity): ActionKind =>
  activity.challenged ? 'challenge' : (activity.asked ?? 'submission')

export const resultOf = (
  activity: ProfileActivity,
  kind: ActionKind = kindOf(activity),
): ActionResult => {
  if (activity.withdrawn) return 'back'
  if (activity.resolved === false) return activity.disputed ? 'court' : 'open'
  if (!activity.disputed) return 'yes'
  if (activity.disputeOutcome === 'Accept')
    return kind === 'challenge' ? 'no' : 'yes'
  if (activity.disputeOutcome === 'Reject')
    return kind === 'challenge' ? 'yes' : 'no'
  return 'none'
}

export const RESULT_TONES: Record<ActionResult, StatusTone> = {
  yes: 'registered',
  open: 'window',
  court: 'contested',
  no: 'off',
  none: 'neutral',
  back: 'neutral',
}

/** Each result in a word, which depends on what was asked for. */
export const RESULT_WORDS: Record<ActionKind, Record<ActionResult, string>> = {
  submission: {
    yes: 'accepted',
    open: 'open',
    court: 'in court',
    no: 'rejected',
    none: 'no ruling',
    back: 'withdrawn',
  },
  removal: {
    yes: 'removed',
    open: 'open',
    court: 'in court',
    no: 'refused',
    none: 'no ruling',
    back: 'withdrawn',
  },
  challenge: {
    yes: 'won',
    open: 'open',
    court: 'in court',
    no: 'lost',
    none: 'no ruling',
    back: 'withdrawn',
  },
}

/* ---------- The record ---------- */

export interface RecordPart {
  result: ActionResult
  count: number
}

export interface KindRecord {
  kind: ActionKind
  total: number
  /** What came of them, leaving out what never happened. */
  parts: RecordPart[]
}

/** How many of one kind there are, and what came of them. */
export const recordOf = (
  activities: ProfileActivity[],
  kind: ActionKind,
): KindRecord => {
  const counts = new Map<ActionResult, number>()
  let total = 0
  for (const activity of activities) {
    if (!isKind(activity, kind)) continue
    total += 1
    const result = resultOf(activity, kind)
    counts.set(result, (counts.get(result) ?? 0) + 1)
  }
  return {
    kind,
    total,
    parts: RESULTS.flatMap((result) => {
      const count = counts.get(result)
      return count ? [{ result, count }] : []
    }),
  }
}

/* ---------- Filters ---------- */

/** The status filter: a result, or every action that was ever challenged. */
export type StatusFilter = 'any' | ActionResult | 'disputed'

export const parseStatus = (params: URLSearchParams): StatusFilter => {
  if (params.get('show') === 'disputed') return 'disputed'
  const status = params.get('status')
  return status === 'disputed'
    ? 'disputed'
    : (RESULTS.find((result) => result === status) ?? 'any')
}

export const hasStatus = (
  activity: ProfileActivity,
  status: StatusFilter,
  view: 'all' | ActionKind,
): boolean =>
  status === 'any' ||
  (status === 'disputed'
    ? !!activity.disputed
    : resultOf(activity, view === 'all' ? undefined : view) === status)

const either = new Intl.ListFormat('en-GB', { type: 'disjunction' })
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

export interface StatusOption {
  value: StatusFilter
  label: string
  count: number
}

/**
 * The statuses a view can be narrowed to, with how many each holds: only
 * those it has. Over every kind at once a result is named by each kind it
 * covers ("Accepted, removed or won").
 */
export const statusOptions = (
  activities: ProfileActivity[],
  view: 'all' | ActionKind,
): StatusOption[] => {
  const words = new Map<ActionResult, Set<string>>()
  const counts = new Map<StatusFilter, number>()
  const add = (status: StatusFilter) =>
    counts.set(status, (counts.get(status) ?? 0) + 1)
  for (const activity of activities) {
    if (!isKind(activity, view)) continue
    const kind = view === 'all' ? kindOf(activity) : view
    const result = resultOf(activity, kind)
    add(result)
    if (activity.disputed) add('disputed')
    const said = words.get(result) ?? new Set<string>()
    said.add(RESULT_WORDS[kind][result])
    words.set(result, said)
  }
  const options: StatusOption[] = RESULTS.flatMap((result) => {
    const count = counts.get(result)
    if (!count) return []
    // In the record's own order of kinds, whatever order the actions are in.
    const said = ACTION_KINDS.map((kind) => RESULT_WORDS[kind][result]).filter(
      (word, index, all) =>
        words.get(result)?.has(word) && all.indexOf(word) === index,
    )
    return [{ value: result, label: capital(either.format(said)), count }]
  })
  const disputed = counts.get('disputed')
  // Every challenge is a dispute, so under Challenges it narrows nothing.
  if (disputed && view !== 'challenge')
    options.push({
      value: 'disputed',
      label: 'Was ever challenged',
      count: disputed,
    })
  return options
}

/** A list, as the filter and the URL name it: "100:0xee15…d990". */
export const listKeyOf = (activity: ProfileActivity): string =>
  `${activity.chainId}:${activity.registryAddress}`

export interface ListOption {
  key: string
  chainId: number
  title: string
  logo?: string
  count: number
}

/** The lists the actions touch, busiest first. */
export const listOptions = (activities: ProfileActivity[]): ListOption[] => {
  const lists = new Map<string, ListOption>()
  for (const activity of activities) {
    const key = listKeyOf(activity)
    const list = lists.get(key)
    if (list) list.count += 1
    else
      lists.set(key, {
        key,
        chainId: activity.chainId,
        title: activity.registryTitle,
        logo: activity.registryLogo,
        count: 1,
      })
  }
  return [...lists.values()].sort(
    (a, b) => b.count - a.count || a.title.localeCompare(b.title, 'en'),
  )
}

/** The activity page in the URL (?page=), 1 when absent or not a number. */
export const parsePage = (value: string | null): number =>
  Math.max(1, Math.floor(Number(value)) || 1)

/* ---------- Search ---------- */

/*
 * The search runs in the browser over everything the page holds of an action:
 * the entry's name and fields where they were read, its address, the list,
 * the entry's ID, the case, the other party and the chain. The names not read
 * yet are the indexer's to search (data.ts, searchHistory). Each action's
 * text is built once and kept beside it, with and without its addresses and
 * IDs: a short word ("ada", "24") is in one of those by chance far more often
 * than on purpose, so they are searched from four characters on, or from 0x.
 */
interface Haystack {
  whole: string
  words: string
}
const haystacks = new WeakMap<ProfileActivity, Haystack>()
const HEX_FROM = 4

const activityHaystack = (
  activity: ProfileActivity,
  address: string,
): Haystack => {
  const cached = haystacks.get(activity)
  if (cached !== undefined) return cached
  const { entry } = activity
  const whole = [
    entry?.name?.text,
    entry?.name?.list,
    entry?.name?.value,
    entry?.name?.network,
    entry?.address?.value,
    entry?.address?.network,
    ...(entry?.fields ?? []),
    activity.registryTitle,
    activity.registryAddress,
    activity.itemID,
    activity.disputeID && `case ${activity.disputeID}`,
    // The profile's own address is in every action of it.
    otherParty(activity, address),
    chainName(activity.chainId),
  ]
    .filter(Boolean)
    .join('\n')
    .toLowerCase()
  const haystack = { whole, words: whole.replace(/0x[0-9a-f…]+/g, '') }
  haystacks.set(activity, haystack)
  return haystack
}

/** The query's words, lowercased: an action matches when it holds them all. */
export const searchTerms = (query: string): string[] =>
  query.trim().toLowerCase().split(/\s+/).filter(Boolean)

/**
 * The actions of `address` that hold every word, or that the indexer found
 * (`also`).
 */
export const searchActivities = (
  activities: ProfileActivity[],
  address: string,
  query: string,
  also?: Set<string>,
): ProfileActivity[] => {
  const terms = searchTerms(query)
  if (terms.length === 0) return activities
  return activities.filter((activity) => {
    if (also?.has(activity.id)) return true
    const { whole, words } = activityHaystack(activity, address)
    return terms.every((term) =>
      (term.length < HEX_FROM && !term.startsWith('0x')
        ? words
        : whole
      ).includes(term),
    )
  })
}

/** The lists whose name holds a word, for the indexer's half of a search. */
export const listsNamed = (
  lists: ListOption[],
  term: string,
  chainId: number,
): string[] =>
  lists
    .filter(
      (list) =>
        list.chainId === chainId && list.title.toLowerCase().includes(term),
    )
    .map((list) => list.key.slice(list.key.indexOf(':') + 1))

/* ---------- A row's status ---------- */

const ASKED: Record<ActionKind, string> = {
  submission: 'Submitted',
  removal: 'Removal requested',
  challenge: 'Challenged',
}

const SETTLED: Record<
  ActionKind,
  Record<Exclude<ActionResult, 'open'>, string>
> = {
  submission: {
    yes: 'Accepted',
    court: 'In court',
    no: 'Rejected',
    none: 'No ruling',
    back: 'Withdrawn',
  },
  removal: {
    yes: 'Removed',
    court: 'Removal in court',
    no: 'Removal refused',
    none: 'No ruling',
    back: 'Withdrawn',
  },
  challenge: {
    yes: 'Challenge won',
    court: 'Challenge in court',
    no: 'Challenge lost',
    none: 'No ruling',
    back: 'Withdrawn',
  },
}

/**
 * What came of an action, in the list pages' words: an open request counts
 * down to `closes`, when its challenge period ends, and past it only waits to
 * be executed. The label alone says what the action was, so a row needs no
 * second mark for it.
 */
export const actionStatus = (
  activity: ProfileActivity,
  view: 'all' | ActionKind = 'all',
  now = 0,
  closes?: number,
): EntryStatusView => {
  const kind = view === 'all' ? kindOf(activity) : view
  const result = resultOf(activity, kind)
  const tone = RESULT_TONES[result]
  if (result === 'open') {
    if (closes === undefined)
      return { tone, label: ASKED[kind], detail: 'open to challenge' }
    if (closes < now)
      return {
        tone: 'neutral',
        label: 'Ready to execute',
        detail:
          kind === 'removal'
            ? 'unchallenged removal'
            : 'unchallenged submission',
      }
    return {
      tone,
      label: ASKED[kind],
      windowStart: activity.timestamp,
      deadline: closes,
      deadlineVerb: 'to challenge',
      passedDetail: 'window closed',
    }
  }
  // A Stake entry stands on its stake for as long as it is there: nothing
  // accepted it, and it can be challenged at any time.
  if (
    result === 'yes' &&
    activity.registryKind === 'permanent' &&
    !activity.disputed
  )
    return { tone, label: 'Staked' }
  return { tone, label: SETTLED[kind][result] }
}

/**
 * The other side of a disputed action, if the data names one: who challenged
 * the address's request, or whose request it challenged.
 */
export const otherParty = (
  activity: ProfileActivity,
  address: string,
): string | undefined =>
  [activity.actor, activity.secondaryActor].find(
    (party) => party && party !== address && party !== ZERO_ADDRESS,
  )

export const registryHref = (
  activity: Pick<ProfileActivity, 'chainId' | 'registryAddress'>,
): string => `/tcr/${activity.chainId}/${activity.registryAddress}`

/** First and last dated action. */
export const coverage = (
  activities: ProfileActivity[],
): { oldest: number; newest: number } | undefined => {
  let oldest = Number.POSITIVE_INFINITY
  let newest = 0
  for (const activity of activities) {
    if (activity.timestamp <= 0) continue
    oldest = Math.min(oldest, activity.timestamp)
    newest = Math.max(newest, activity.timestamp)
  }
  return newest > 0 ? { oldest, newest } : undefined
}

export interface ChainActivity {
  chainId: number
  stats: AddressStats
}

/** Chains where the address acted or governs a list, busiest first. */
export const activeChains = (
  breakdown: Record<number, AddressStats> | undefined,
): ChainActivity[] =>
  Object.entries(breakdown ?? {})
    .map(([chainId, stats]) => ({ chainId: Number(chainId), stats }))
    .filter(({ stats }) => stats.activity > 0 || stats.governedLists > 0)
    .sort((a, b) => b.stats.activity - a.stats.activity)

/** "Ethereum", "Ethereum and Gnosis", "Ethereum, Gnosis and Sepolia". */
// en-GB, as Browse and the dashboard write lists: no serial comma.
const chainListFormat = new Intl.ListFormat('en-GB', {
  style: 'long',
  type: 'conjunction',
})
export const chainNames = (chainIds: number[]): string =>
  chainListFormat.format(chainIds.map(chainName))

/** "Ethereum or Gnosis", after a negative. */
const eitherChainFormat = new Intl.ListFormat('en-GB', {
  style: 'long',
  type: 'disjunction',
})
export const eitherChain = (chainIds: number[]): string =>
  eitherChainFormat.format(chainIds.map(chainName))

const integer = new Intl.NumberFormat('en-US')
export const formatInt = (value: number): string =>
  integer.format(Math.round(value))

/* ---------- Scope ---------- */

/**
 * Every figure, the chart and the lists describe one scope: one chain, or all
 * of them. "All chains" is the main networks, as it is on the dashboard: what
 * was tried on a test network is practice, and is shown when it is picked.
 */
export type Scope = 'all' | number

export const parseScope = (value: string | null): Scope | undefined => {
  const chainId = Number(value)
  return value && (SUPPORTED_CHAIN_IDS as number[]).includes(chainId)
    ? chainId
    : undefined
}

export const inScope = (scope: Scope, chainId: number): boolean =>
  scope === 'all' ? !TESTNET_CHAIN_IDS.includes(chainId) : scope === chainId

/** The chains a scope covers. */
export const scopeChains = (scope: Scope): number[] =>
  SUPPORTED_CHAIN_IDS.filter((chainId) => inScope(scope, chainId))

/**
 * The scope a profile opens on: the main networks, unless the address is only
 * on a test network, whose own page would otherwise open empty.
 */
export const openingScope = (chains: ChainActivity[]): Scope =>
  chains.length > 0 &&
  chains.every((chain) => TESTNET_CHAIN_IDS.includes(chain.chainId))
    ? chains[0].chainId
    : 'all'

/* ---------- Juror on Curate ---------- */

/**
 * The juror badge for a scope: the chains in it added up ("All chains" is
 * the mainnets, no testnet). It is a record,
 * not a goal, so it carries no progress; and it claims only what was read:
 * a chain that was not read is named, never counted as zero.
 */
export interface JurorBadgeView {
  state: 'loading' | 'ready' | 'unavailable'
  /** Seats held in disputes over Curate lists. */
  seats: number
  /** The disputes those seats sit in. */
  cases: number
  /** Seats voted in; undefined when some chain's votes could not be read. */
  votes?: number
  /** Seats in a round still collecting votes, not voted yet. */
  voting: number
  /** Chains in the scope that could not be read: the figures are lower bounds. */
  unread: number[]
  /** Chains in the scope whose seats ran past the read's cap. */
  capped: number[]
  /** Chains in the scope with seats whose votes could not be read. */
  votesUnread: number[]
}

export const jurorBadge = (
  jury: CurateJury | undefined,
  scope: Scope,
  pending: boolean,
): JurorBadgeView => {
  const view: JurorBadgeView = {
    state: pending ? 'loading' : 'unavailable',
    seats: 0,
    cases: 0,
    votes: 0,
    voting: 0,
    unread: [],
    capped: [],
    votesUnread: [],
  }
  if (!jury) return view
  const chains = scopeChains(scope)
  for (const chainId of chains) {
    const chain = jury.chains[chainId]
    if (!chain) {
      view.unread.push(chainId)
      continue
    }
    view.seats += chain.seats
    view.cases += chain.cases
    view.voting += chain.voting
    if (chain.capped) view.capped.push(chainId)
    if (chain.votes === undefined) view.votesUnread.push(chainId)
    else if (view.votes !== undefined) view.votes += chain.votes
  }
  if (view.votesUnread.length > 0) view.votes = undefined
  // Nothing in the scope was read: no figure at all, never a 0.
  view.state = view.unread.length === chains.length ? 'unavailable' : 'ready'
  return view
}

/**
 * What the juror figures count, in one sentence, and the one limit no
 * caption names (a chain whose seats ran past the read's cap); a chain not
 * read and votes not read are said beside the figures.
 */
export const jurorTip = (juror: JurorBadgeView): string =>
  [
    'Seats and votes as a Kleros juror in Curate disputes, Classic lists included.',
    juror.capped.length > 0 &&
      `On ${chainNames(juror.capped)} the read stops at ${formatInt(JURY_SEAT_LIMIT)} seats.`,
  ]
    .filter(Boolean)
    .join(' ')

/* ---------- Roles ---------- */

/**
 * What an address is on Curate, in a fixed order, for the profile's
 * eyebrow: a curator acted on a list (submitted, removed or challenged), a
 * governor governs one, a juror was drawn in a Curate dispute. Empty when
 * none is known.
 */
export const profileRoles = ({
  acted,
  governs,
  judges,
}: {
  acted: boolean
  governs: boolean
  judges: boolean
}): string[] =>
  [acted && 'Curator', governs && 'Governor', judges && 'Juror'].filter(
    (role): role is string => Boolean(role),
  )

/* ---------- Activity over time ---------- */

const DAY = 86_400

export type BucketUnit = 'day' | 'week' | 'month'

export interface ActivityBuckets {
  unit: BucketUnit
  /** Unix seconds each bucket starts at (UTC), oldest first. */
  starts: number[]
  /** One full label per bucket, for the tooltip ("Week of 6 Oct 2026"). */
  labels: string[]
  /** One short label per bucket, for the axis ("6 Oct", "Oct 2026"). */
  axisLabels: string[]
  /** Submissions and removal requests made by the address. */
  requests: number[]
  /** Challenges the address raised. */
  challenges: number[]
}

const dayStart = (t: number) => Math.floor(t / DAY) * DAY
const weekStart = (t: number) => {
  const day = dayStart(t)
  // Weeks start on Monday (UTC).
  return day - ((new Date(day * 1000).getUTCDay() + 6) % 7) * DAY
}
const monthStart = (t: number) => {
  const date = new Date(t * 1000)
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1) / 1000
}
const bucketOf = (t: number, unit: BucketUnit) =>
  unit === 'day' ? dayStart(t) : unit === 'week' ? weekStart(t) : monthStart(t)

const dayLabel = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
})
const monthLabel = new Intl.DateTimeFormat('en-GB', {
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})
const fullDayLabel = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})
/** Full label of a bucket: "8 Oct 2026", "Week of 6 Oct 2026", "Oct 2026". */
export const bucketLabel = (start: number, unit: BucketUnit): string => {
  const date = new Date(start * 1000)
  if (unit === 'month') return monthLabel.format(date)
  if (unit === 'week') return `Week of ${fullDayLabel.format(date)}`
  return fullDayLabel.format(date)
}

/** Short label of a bucket for the axis: "8 Oct", "Oct 2026". */
export const bucketAxisLabel = (start: number, unit: BucketUnit): string => {
  const date = new Date(start * 1000)
  if (unit === 'month') return monthLabel.format(date)
  return dayLabel.format(date)
}

/**
 * The profile chart's windows (round 13: "the selector of 30D, 6M … just
 * identical to the dashboard timeframes"): the dashboard's own, bucket for
 * bucket. 30 days by day, 6 months and a year by week, 3 years by month,
 * each ending in the bucket that holds now.
 */
const RANGE_WINDOWS: Record<ChartRange, { unit: BucketUnit; count: number }> = {
  '30d': { unit: 'day', count: 30 },
  '6m': { unit: 'week', count: 26 },
  '1y': { unit: 'week', count: 52 },
  '3y': { unit: 'month', count: 36 },
}

const previousStart = (start: number, unit: BucketUnit) => {
  if (unit === 'day') return start - DAY
  if (unit === 'week') return start - 7 * DAY
  const date = new Date(start * 1000)
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth() - 1, 1) / 1000
}

/** Where each of a range's buckets starts, oldest first. */
const rangeStarts = (range: ChartRange, now: number): number[] => {
  const { unit, count } = RANGE_WINDOWS[range]
  const starts = [bucketOf(now, unit)]
  while (starts.length < count) starts.unshift(previousStart(starts[0], unit))
  return starts
}

/**
 * The range a profile opens on: the shortest one that holds everything the
 * address did, so a curator of two months is not a spike at the end of three
 * empty years, and a curator of four years opens on the longest there is.
 */
export const openingRange = (
  activities: ProfileActivity[],
  now: number,
): ChartRange => {
  const span = coverage(activities)
  if (!span) return '3y'
  return (
    (['30d', '6m', '1y'] as const).find(
      (range) => rangeStarts(range, now)[0] <= span.oldest,
    ) ?? '3y'
  )
}

/**
 * The actions counted per bucket over a range; undefined when the address has
 * no dated action at all, and zeros when it has some, none in the range.
 */
export const rangeBuckets = (
  activities: ProfileActivity[],
  range: ChartRange,
  now: number,
): ActivityBuckets | undefined => {
  if (!coverage(activities)) return undefined
  const { unit } = RANGE_WINDOWS[range]
  const starts = rangeStarts(range, now)
  const position = new Map(starts.map((start, index) => [start, index]))
  const requests = starts.map(() => 0)
  const challenges = starts.map(() => 0)
  for (const activity of activities) {
    if (activity.timestamp <= 0) continue
    const index = position.get(bucketOf(activity.timestamp, unit))
    if (index === undefined) continue
    if (activity.challenged) challenges[index] += 1
    else requests[index] += 1
  }
  return {
    unit,
    starts,
    labels: starts.map((start) => bucketLabel(start, unit)),
    axisLabels: starts.map((start) => bucketAxisLabel(start, unit)),
    requests,
    challenges,
  }
}
