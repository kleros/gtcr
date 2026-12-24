import { gql } from 'graphql-request'
import { request } from 'utils/indexer-request'
import { readContract } from '@wagmi/core'
import {
  BaseError,
  ContractFunctionRevertedError,
  ContractFunctionZeroDataError,
  erc20Abi,
  type Abi,
} from 'viem'
import standardAbi from 'assets/abis/LightGeneralizedTCR.json'
import permanentAbi from 'assets/abis/PermanentGTCR.json'
import { NETWORKS, NETWORKS_INFO } from 'config/networks'
import { subgraphUrl, subgraphUrlPermanent } from 'config/tcr-addresses'
import { wagmiConfig } from 'config/wagmi'
import { readStakeArbitrationParams } from 'utils/stake-arbitration-params'
import {
  describeEntry,
  oneLine,
  type EntryLine,
  type EntryProp,
} from 'utils/entry-name'
import { likePattern } from 'utils/like-pattern'
import {
  buildActivityHref,
  fetchDashboardData,
  fetchTestnetDashboardData,
  normalizeAddress,
  shortAddress,
  withTestnetLists,
  ZERO_ADDRESS,
} from 'pages/dashboard/data'
import {
  DashboardActivity,
  DashboardRegistry,
  RegistryKind,
} from 'pages/dashboard/types'
import { TESTNET_CHAIN_IDS } from 'pages/dashboard/view'
import {
  readVerifiedSets,
  withVerified,
} from 'components/curate/registry-shared-verified'
import { badgeLevel, type BadgeLevel } from './levels'

const PROFILE_QUERY_TIMEOUT_MS = 10_000
/** Rows per indexer page; both indexers serve up to 1,000. */
const PAGE_ROWS = 1000
/** Pages read at once after the first one came back full. */
const PAGE_BATCH = 4
/**
 * Envio takes any offset; The Graph skips at most 5,000 rows. 30 pages
 * count the Librarian's top level (25,000 submissions, levels.ts) on one
 * chain; the busiest Librarian had 6,009 submissions (2026-11-24).
 */
const ENVIO_MAX_PAGES = 30
const PERMANENT_MAX_PAGES = 6
/**
 * Standard requests read per chain at most (Stake Curate: 6,000).
 * The figures count every request read; a chain that reaches the ceiling is
 * reported in cappedChains and its figures are lower bounds.
 */
export const PROFILE_LIMIT = PAGE_ROWS * ENVIO_MAX_PAGES
export const PERMANENT_PROFILE_LIMIT = PAGE_ROWS * PERMANENT_MAX_PAGES
/**
 * Actions whose entries are named with the profile itself, so its first pages
 * never fill in under the reader; the others are named as they are shown
 * (readEntryLines).
 */
export const NAMED_AT_FIRST = 100
/** Entries one search of an address's history finds at most, per chain. */
export const SEARCH_LIMIT = 1000
/**
 * Governor reads in flight at once. Every indexed list is read, in rounds of
 * this size, so "governs no list" is never said of a list nobody read.
 */
const GOVERNANCE_READ_BATCH = 200
export const SUPPORTED_CHAIN_IDS = [
  NETWORKS.ethereum,
  NETWORKS.gnosis,
  NETWORKS.sepolia,
]

const ENVIO_PROFILE_QUERY = gql`
  query EnvioProfile(
    $chainId: Int!
    $address: String!
    $limit: Int!
    $offset: Int!
  ) {
    standardRequests: LRequest(
      limit: $limit
      offset: $offset
      where: {
        chainId: { _eq: $chainId }
        _or: [
          { requester: { _eq: $address } }
          { challenger: { _eq: $address } }
        ]
      }
      order_by: [{ submissionTime: desc }, { id: asc }]
    ) {
      id
      chainId
      registry_id
      requestType
      requester
      challenger
      deposit
      disputeID
      disputed
      resolved
      disputeOutcome
      submissionTime
      challengeTime
      resolutionTime
      registry {
        title
      }
    }
  }
`

const PERMANENT_PROFILE_QUERY = gql`
  query PermanentProfile($address: String!, $first: Int!, $skip: Int!) {
    submissions(
      first: $first
      skip: $skip
      where: { submitter: $address }
      orderBy: createdAt
      orderDirection: desc
    ) {
      id
      createdAt
      submitter
      finishedAt
      item {
        itemID
        status
        registry {
          id
        }
        challenges(first: 20, orderBy: createdAt, orderDirection: desc) {
          challenger
          disputeID
          disputeOutcome
          resolutionTime
        }
      }
    }
    challenges(
      first: $first
      skip: $skip
      where: { challenger: $address }
      orderBy: createdAt
      orderDirection: desc
    ) {
      id
      createdAt
      challenger
      disputeID
      disputeOutcome
      resolutionTime
      challengerStake
      item {
        itemID
        registry {
          id
        }
      }
    }
  }
`

/*
 * The entries behind the actions on show, by id: their fields name each row.
 * Never inside the paged queries above, which would carry every field of up
 * to 30,000 requests.
 */
const ENTRY_NAMES_QUERY = gql`
  query EntryNames($ids: [String!]!, $chainId: Int!) {
    LItem(where: { id: { _in: $ids }, chainId: { _eq: $chainId } }) {
      id
      props {
        label
        value
        isIdentifier
        itemType
      }
    }
  }
`

const STAKE_ENTRY_NAMES_QUERY = gql`
  query StakeEntryNames($ids: [ID!]!) {
    items(first: 1000, where: { id_in: $ids }) {
      id
      metadata {
        props {
          label
          value
          isIdentifier
          type
        }
      }
    }
  }
`

/*
 * The address's requests whose entry matches a search, whatever page of its
 * history they are on.
 */
const SEARCH_QUERY = gql`
  query SearchOwnRequests($where: LRequest_bool_exp!, $limit: Int!) {
    LRequest(
      where: $where
      limit: $limit
      order_by: [{ submissionTime: desc }, { id: asc }]
    ) {
      id
      chainId
    }
  }
`

export interface AddressBadge extends BadgeLevel {
  id: 'librarian' | 'sheriff' | 'maintainer'
  label: string
  /** What the badge counts, plural ("submissions"). */
  unit: string
  /** Singular of `unit`. */
  one: string
  /** Level 1 or above. */
  earned: boolean
}

export interface AddressStats {
  submissions: number
  removals: number
  challenges: number
  governedLists: number
  /** Requests it took part in, whichever side it was on. */
  activity: number
}

export interface GovernanceParams {
  governor?: string
  arbitrator?: string
  arbitratorExtraData?: string
  relayerContract?: string
  connectedTCR?: string
  metaEvidenceUpdates?: string
  metaEvidenceURI?: string
  submissionBaseDeposit?: string
  submissionChallengeBaseDeposit?: string
  removalBaseDeposit?: string
  removalChallengeBaseDeposit?: string
  challengePeriodDuration?: string
  submissionMinDeposit?: string
  submissionPeriod?: string
  reinclusionPeriod?: string
  withdrawingPeriod?: string
  challengeStakeMultiplier?: string
  winnerStakeMultiplier?: string
  loserStakeMultiplier?: string
  sharedStakeMultiplier?: string
  tokenSymbol?: string
}

export interface GovernedRegistry extends DashboardRegistry {
  governor?: string
  params?: GovernanceParams
}

/**
 * An action together with the state the indexers carry for its request. How it
 * ended is worked out from these fields (view.ts), so the page only claims
 * what the data knows.
 */
export interface ProfileActivity extends Omit<DashboardActivity, 'outcome'> {
  /** Standard (including requests) or Stake: which indexer holds the entry. */
  registryKind: RegistryKind
  /** What this address asked for; absent when it only challenged. */
  asked?: 'submission' | 'removal'
  /** This address challenged the request (its own, now and then). */
  challenged?: boolean
  /** The request was challenged and sent to court. */
  disputed?: boolean
  /** The request executed or the court ruled; false while it is pending. */
  resolved?: boolean
  /** Ruling once resolved: Accept favors the requester, Reject the challenger, None is no ruling. */
  disputeOutcome?: string
  /** A Stake entry its submitter took back. */
  withdrawn?: boolean
  /** When the request was made: its challenge period runs from then. */
  requestedAt?: number
  /** The registry's logo (IPFS path or URL), when the registry index has one. */
  registryLogo?: string
  /** The list is Kleros Verified (the shared rule, stamped on the index). */
  registryVerified?: boolean
}

export interface AddressProfileData {
  address: string
  generatedAt: number
  stats: AddressStats
  badges: AddressBadge[]
  /** Every action read, newest first. */
  activities: ProfileActivity[]
  /** Per chain; governedLists stays 0 here (see fetchGovernedRegistries). */
  chainBreakdown: Record<number, AddressStats>
  /**
   * Chains where the read stopped before the end (the page ceiling, or a page
   * that failed after the first): older requests were cut, so the counts
   * there are lower bounds.
   */
  cappedChains: number[]
  /**
   * Chains where an indexer did not answer at all (its first page failed or
   * timed out): their actions are missing, so the counts are lower bounds
   * and an empty profile there is unknown, never "no activity". A chain
   * whose indexer is not configured is not listed: it has no rows to read.
   */
  failedChains: number[]
}

/** The lists the governance scan reads, with the chains it could not cover. */
export interface RegistryIndex {
  registries: DashboardRegistry[]
  /** Chains whose lists did not load: none of their lists was read. */
  missingChains: number[]
}

/** The lists whose governor() is an address, and where the scan fell short. */
export interface GovernanceScan {
  registries: GovernedRegistry[]
  /**
   * Chains where some list's governor() could not be read (or whose lists
   * did not load): the scan is partial there, so its count is a lower bound.
   */
  unreadChains: number[]
}

const toNumber = (value: unknown): number => {
  const parsed = Number(value ?? 0)
  return Number.isFinite(parsed) ? parsed : 0
}

export const emptyStats = (): AddressStats => ({
  submissions: 0,
  removals: 0,
  challenges: 0,
  governedLists: 0,
  activity: 0,
})

const addStats = (target: AddressStats, source: Partial<AddressStats>) => {
  target.submissions += source.submissions ?? 0
  target.removals += source.removals ?? 0
  target.challenges += source.challenges ?? 0
  target.governedLists += source.governedLists ?? 0
  target.activity += source.activity ?? 0
}

/** The title a list goes by here when its own is not known. */
const UNTITLED = /^(Stake list|List) 0x/

/** A case's number as text; case 0 is a case. */
const disputeNumber = (value: unknown): string | undefined =>
  value === undefined || value === null || value === ''
    ? undefined
    : String(value)

const registryTitle = (
  address: string,
  title?: string | null,
  kind?: RegistryKind,
) => {
  if (title && title.trim() && title.trim() !== '-') return title.trim()
  if (kind === 'permanent') return `Stake list ${shortAddress(address)}`
  return `List ${shortAddress(address)}`
}

const safeRequest = async <T>(
  url: string | undefined,
  query: string,
  variables: Record<string, unknown>,
): Promise<T | null> => {
  if (!url) return null
  // A slow indexer is cut off, not left running: the request is aborted and
  // its timer cleared (as the dashboard's reads do).
  const controller = new AbortController()
  const timer = window.setTimeout(
    () => controller.abort(),
    PROFILE_QUERY_TIMEOUT_MS,
  )
  try {
    return await request<T>({
      url,
      document: query,
      variables,
      signal: controller.signal,
    })
  } catch (err) {
    console.warn('Address profile query failed', err)
    return null
  } finally {
    window.clearTimeout(timer)
  }
}

/** What one action adds to the figures; a self-challenge counts on both sides. */
const countOf = (activity: ProfileActivity): Partial<AddressStats> => ({
  submissions: activity.asked === 'submission' ? 1 : 0,
  removals: activity.asked === 'removal' ? 1 : 0,
  challenges: activity.challenged ? 1 : 0,
  activity: 1,
})

const requestToActivity = (
  requestEntity: any,
  address: string,
): ProfileActivity | null => {
  const chainId = toNumber(requestEntity.chainId)
  const registryAddress = normalizeAddress(requestEntity.registry_id)
  const itemID = requestEntity.id?.split('@')?.[0]
  const requester = normalizeAddress(requestEntity.requester)
  const challenger = normalizeAddress(requestEntity.challenger)
  const isRequester = requester === address
  const isChallenger = challenger === address && challenger !== ZERO_ADDRESS
  // The query matches the challenger field too, and unchallenged requests
  // carry the zero address there: those are not this address's actions.
  if (!isRequester && !isChallenger) return null
  const requestType =
    requestEntity.requestType === 'ClearingRequested' ? 'removal' : 'submission'
  const disputed = Boolean(requestEntity.disputed)
  return {
    id: `profile-standard-${chainId}-${requestEntity.id}`,
    chainId,
    registryAddress,
    registryTitle: registryTitle(
      registryAddress,
      requestEntity.registry?.title,
      'standard',
    ),
    registryKind: 'standard',
    itemID,
    actor: requester,
    secondaryActor: challenger,
    kind: isChallenger ? 'challenge' : requestType,
    requestType,
    asked: isRequester ? requestType : undefined,
    challenged: isChallenger,
    status: isChallenger
      ? 'Challenged'
      : requestType === 'removal'
        ? 'Removal requested'
        : 'Submitted',
    timestamp:
      (isChallenger && toNumber(requestEntity.challengeTime)) ||
      toNumber(requestEntity.submissionTime) ||
      toNumber(requestEntity.resolutionTime),
    requestedAt: toNumber(requestEntity.submissionTime),
    href: buildActivityHref(chainId, registryAddress, itemID),
    disputed,
    disputeID: disputed ? disputeNumber(requestEntity.disputeID) : undefined,
    resolved: Boolean(requestEntity.resolved),
    disputeOutcome: requestEntity.disputeOutcome ?? undefined,
  }
}

/**
 * A Stake submission stands until it is taken back or lost: `finishedAt` is
 * the ruling's own time when a challenge ended it, and otherwise the
 * submitter's withdrawal.
 */
const permanentSubmissionToActivity = (
  submission: any,
  chainId: number,
): ProfileActivity => {
  const registryAddress = normalizeAddress(submission.item?.registry?.id)
  const finishedAt = toNumber(submission.finishedAt)
  const challenges: any[] = submission.item?.challenges ?? []
  const ended =
    finishedAt > 0
      ? challenges.find((row) => toNumber(row?.resolutionTime) === finishedAt)
      : undefined
  const open =
    finishedAt === 0 && submission.item?.status === 'Disputed'
      ? challenges.find((row) => !row?.disputeOutcome)
      : undefined
  const challenge = ended ?? open
  return {
    id: `profile-permanent-submission-${chainId}-${submission.id}`,
    chainId,
    registryAddress,
    registryTitle: registryTitle(registryAddress, null, 'permanent'),
    registryKind: 'permanent',
    itemID: submission.item?.itemID,
    actor: normalizeAddress(submission.submitter),
    secondaryActor: challenge && normalizeAddress(challenge.challenger),
    kind: 'submission',
    requestType: 'submission',
    asked: 'submission',
    status: 'Submitted',
    timestamp: toNumber(submission.createdAt),
    href: buildActivityHref(chainId, registryAddress, submission.item?.itemID),
    disputed: Boolean(challenge),
    disputeID: disputeNumber(challenge?.disputeID),
    resolved: !open,
    disputeOutcome: ended?.disputeOutcome ?? undefined,
    withdrawn: finishedAt > 0 && !ended,
  }
}

const permanentChallengeToActivity = (
  challenge: any,
  chainId: number,
): ProfileActivity => {
  const registryAddress = normalizeAddress(challenge.item?.registry?.id)
  return {
    id: `profile-permanent-challenge-${chainId}-${challenge.id}`,
    chainId,
    registryAddress,
    registryTitle: registryTitle(registryAddress, null, 'permanent'),
    registryKind: 'permanent',
    itemID: challenge.item?.itemID,
    actor: normalizeAddress(challenge.challenger),
    kind: 'challenge',
    challenged: true,
    status: 'Challenged',
    timestamp: toNumber(challenge.createdAt),
    href: buildActivityHref(chainId, registryAddress, challenge.item?.itemID),
    disputed: true,
    disputeID: disputeNumber(challenge.disputeID),
    // The permanent subgraph sets disputeOutcome (and resolutionTime) only
    // once the court has ruled; before that the dispute is open.
    resolved:
      Boolean(challenge.disputeOutcome) ||
      toNumber(challenge.resolutionTime) > 0,
    disputeOutcome: challenge.disputeOutcome ?? undefined,
  }
}

export const abiForKind = (kind: RegistryKind): Abi => {
  if (kind === 'permanent') return permanentAbi as Abi
  return standardAbi as Abi
}

const callParam = async (
  registry: DashboardRegistry,
  functionName: string,
): Promise<string | undefined> => {
  const value = await readContract(wagmiConfig, {
    chainId: registry.chainId,
    address: registry.address as `0x${string}`,
    abi: abiForKind(registry.kind),
    functionName,
  } as any)
  if (typeof value === 'string') return value
  if (typeof value === 'bigint') return value.toString()
  if (value && typeof value === 'object' && 'toString' in value)
    return String(value)
  return value === undefined || value === null ? undefined : String(value)
}

const readParam = async (
  registry: DashboardRegistry,
  functionName: string,
): Promise<string | undefined> => {
  try {
    return await callParam(registry, functionName)
  } catch (err) {
    console.warn('Governance read failed', registry.address, functionName, err)
    return undefined
  }
}

/**
 * True when the chain answered the call: it reverted, or the address holds
 * no such function. Anything else (a node down, a timeout) is no answer.
 */
const chainAnswered = (err: unknown): boolean =>
  err instanceof BaseError &&
  !!err.walk(
    (cause) =>
      cause instanceof ContractFunctionRevertedError ||
      cause instanceof ContractFunctionZeroDataError,
  )

/**
 * A list's governor, lowercase: '' when the contract answered without one,
 * undefined when the read itself failed (so the list was not read).
 */
const readGovernor = async (
  registry: DashboardRegistry,
): Promise<string | undefined> => {
  try {
    return normalizeAddress(await callParam(registry, 'governor'))
  } catch (err) {
    if (chainAnswered(err)) return ''
    console.warn('Governor read failed', registry.address, err)
    return undefined
  }
}

const readTokenSymbol = async (
  registry: DashboardRegistry,
): Promise<string | undefined> => {
  if (!registry.token) return undefined
  try {
    const symbol = await readContract(wagmiConfig, {
      chainId: registry.chainId,
      address: registry.token as `0x${string}`,
      abi: erc20Abi,
      functionName: 'symbol',
    })
    return typeof symbol === 'string' && symbol ? symbol : undefined
  } catch (err) {
    console.warn('Token symbol read failed', registry.token, err)
    return undefined
  }
}

const readGovernanceParams = async (
  registry: DashboardRegistry,
): Promise<GovernanceParams> => {
  const common = ['governor', 'arbitrator'] as const
  const standard = [
    'arbitratorExtraData',
    'challengePeriodDuration',
    'submissionBaseDeposit',
    'submissionChallengeBaseDeposit',
    'removalBaseDeposit',
    'removalChallengeBaseDeposit',
    'winnerStakeMultiplier',
    'loserStakeMultiplier',
    'sharedStakeMultiplier',
    'relayerContract',
    'metaEvidenceUpdates',
  ] as const
  const permanent = [
    'submissionMinDeposit',
    'submissionPeriod',
    'reinclusionPeriod',
    'withdrawingPeriod',
    'challengeStakeMultiplier',
    'winnerStakeMultiplier',
    'loserStakeMultiplier',
    'sharedStakeMultiplier',
  ] as const

  const names =
    registry.kind === 'permanent'
      ? [...common, ...permanent]
      : [...common, ...standard]
  const entries = await Promise.all(
    names.map(async (name) => [name, await readParam(registry, name)] as const),
  )
  const params = Object.fromEntries(
    entries.filter(([, value]) => value !== undefined),
  ) as GovernanceParams

  if (registry.kind === 'permanent') {
    // The court new challenges use is the latest settings entry on chain (a
    // Stake list has no getter for it). The index's copy can be a day old,
    // so it is only shown when the chain can't be read.
    const live = await readStakeArbitrationParams(
      registry.chainId,
      registry.address,
    ).catch((err: unknown) => {
      console.warn('Governance read failed', registry.address, err)
      return undefined
    })
    const extraData = live?.arbitratorExtraData ?? registry.arbitratorExtraData
    if (extraData) params.arbitratorExtraData = extraData
    if (registry.metaEvidenceURI)
      params.metaEvidenceURI = registry.metaEvidenceURI
    params.tokenSymbol = await readTokenSymbol(registry)
  }

  return params
}

/**
 * The registry index (every indexed list with its title and logo), its
 * Kleros Verified standing stamped by the shared rule
 * (components/curate/verified-rule.ts). The page passes one that reads the shared
 * query caches, so the profile, the governance scan and the dashboard and
 * browse pages share one load.
 */
export type RegistryIndexReader = () => Promise<RegistryIndex>

const readRegistryIndex: RegistryIndexReader = async () => {
  const [mainnets, testnet, sets] = await Promise.all([
    fetchDashboardData(),
    fetchTestnetDashboardData(),
    readVerifiedSets(SUPPORTED_CHAIN_IDS),
  ])
  const dashboard = withTestnetLists(mainnets, testnet)
  return {
    registries: withVerified(dashboard.registries, sets),
    missingChains: dashboard.listFailedChains ?? [],
  }
}

/**
 * The lists whose governor() is this address, with their parameters. Read
 * apart from the profile: one governor() call per indexed list takes a few
 * seconds, and the figures, chart and list should not wait for it. A list
 * whose governor() could not be read is not counted as "not governed": its
 * chain is reported in `unreadChains`, like a chain whose lists did not load.
 */
export const fetchGovernedRegistries = async (
  rawAddress: string,
  readIndex: RegistryIndexReader = readRegistryIndex,
): Promise<GovernanceScan> => {
  const address = normalizeAddress(rawAddress)
  const { registries, missingChains } = await readIndex()
  const governed: GovernedRegistry[] = []
  const unreadChains = new Set(missingChains)
  for (
    let start = 0;
    start < registries.length;
    start += GOVERNANCE_READ_BATCH
  ) {
    const round = await Promise.all(
      registries
        .slice(start, start + GOVERNANCE_READ_BATCH)
        .map(async (registry) => {
          const governor = await readGovernor(registry)
          if (governor === undefined) {
            unreadChains.add(registry.chainId)
            return null
          }
          if (!governor || governor !== address) return null
          const params = await readGovernanceParams(registry)
          return { ...registry, governor, params } satisfies GovernedRegistry
        }),
    )
    for (const registry of round) if (registry) governed.push(registry)
  }
  return { registries: governed, unreadChains: [...unreadChains] }
}

/**
 * One list's governance, read for its own page: its governor and every
 * parameter the update dialog edits, from the chain, exactly as the scan
 * above reads each list it finds. It throws when the governor itself could
 * not be read, so a dialog never opens on a list it knows nothing about.
 */
export const readListGovernance = async (
  registry: DashboardRegistry,
): Promise<GovernedRegistry> => {
  const params = await readGovernanceParams(registry)
  if (params.governor === undefined)
    throw new Error(`The governor of ${registry.address} could not be read`)
  return {
    ...registry,
    governor: normalizeAddress(params.governor),
    params,
  }
}

/**
 * Reads an indexer page by page until a page comes back short. The first page
 * is read alone; after that, pages are read PAGE_BATCH at a time. Rows are
 * kept once per id, so a row that shifts across a page boundary while the
 * pages are read is not counted twice. `cut` is true when the read stopped
 * before the end (the page ceiling, or a page that failed after the first):
 * the rows are then the most recent ones and every count is a lower bound.
 * `failed` is true when the first page itself did not load: no row was read,
 * which says nothing about the address.
 */
const readPages = async (
  fetchPage: (
    page: number,
  ) => Promise<Record<string, any[] | undefined> | null>,
  keys: string[],
  maxPages: number,
): Promise<{ rows: Record<string, any[]>; cut: boolean; failed: boolean }> => {
  const rows: Record<string, any[]> = Object.fromEntries(
    keys.map((key) => [key, []]),
  )
  const seen = new Set<string>()
  const append = (payload: Record<string, any[] | undefined>) => {
    for (const key of keys)
      for (const row of payload[key] ?? []) {
        const id = `${key}:${row?.id}`
        if (row?.id !== undefined && seen.has(id)) continue
        seen.add(id)
        rows[key].push(row)
      }
  }
  const full = (payload: Record<string, any[] | undefined>) =>
    keys.some((key) => (payload[key]?.length ?? 0) >= PAGE_ROWS)

  const first = await fetchPage(0)
  if (!first) return { rows, cut: false, failed: true }
  append(first)
  if (!full(first)) return { rows, cut: false, failed: false }
  let page = 1
  while (page < maxPages) {
    const batch = Array.from(
      { length: Math.min(PAGE_BATCH, maxPages - page) },
      (_, index) => page + index,
    )
    const payloads = await Promise.all(batch.map(fetchPage))
    for (const payload of payloads) {
      if (!payload) return { rows, cut: true, failed: false }
      append(payload)
      if (!full(payload)) return { rows, cut: false, failed: false }
    }
    page += batch.length
  }
  return { rows, cut: true, failed: false }
}

/** An indexer with no URL has nothing to read: no rows, and not a failure. */
const unconfigured = (keys: string[]) => ({
  rows: Object.fromEntries(keys.map((key) => [key, [] as any[]])),
  cut: false,
  failed: false,
})

/* ---------- What the entries are (utils/entry-name.ts) ---------- */

/** An action's entry, the same for every request about it. */
export const entryKey = (
  activity: Pick<ProfileActivity, 'chainId' | 'itemID' | 'registryAddress'>,
): string =>
  `${activity.chainId}:${(activity.itemID ?? '').toLowerCase()}@${activity.registryAddress}`

/**
 * What the given actions' entries are (their name, the address they are
 * about, their logo), by entryKey: one query per chain and list kind. An
 * entry whose fields say nothing gets an empty line; one that could not be
 * read is left out, so it can be asked for again.
 *
 * An entry that is itself a list (on a list of lists) takes that list's
 * title from the index: a plain address is looked up on the entry's own
 * chain, a rich one on the chain it names, never on another, since the same
 * address can be a different contract (or nothing) elsewhere.
 */
export const readEntryLines = async (
  activities: ProfileActivity[],
  registries: DashboardRegistry[],
): Promise<Map<string, EntryLine>> => {
  const groups = new Map<string, Set<string>>()
  for (const activity of activities) {
    if (!activity.itemID) continue
    const group = `${activity.registryKind}:${activity.chainId}`
    const ids = groups.get(group) ?? new Set<string>()
    ids.add(`${activity.itemID.toLowerCase()}@${activity.registryAddress}`)
    groups.set(group, ids)
  }
  const titles = new Map(
    registries.map((registry) => [
      `${registry.chainId}:${normalizeAddress(registry.address)}`,
      registry.title,
    ]),
  )
  const lines = new Map<string, EntryLine>()
  const keep = (chainId: number, id: string, props: EntryProp[]) => {
    const line = describeEntry(props) ?? {}
    const { name } = line
    if (name?.address && name.value && name.chainId !== null) {
      const title = titles.get(
        `${name.chainId ?? chainId}:${normalizeAddress(name.value)}`,
      )
      if (title && !UNTITLED.test(title)) name.list = title
    }
    lines.set(`${chainId}:${id.toLowerCase()}`, line)
  }
  await Promise.all(
    [...groups].map(async ([group, set]) => {
      const [kind, chain] = group.split(':')
      const chainId = Number(chain)
      const ids = [...set]
      if (kind === 'permanent') {
        const result = await safeRequest<{
          items?: {
            id: string
            metadata?: { props?: any[] | null } | null
          }[]
        }>(subgraphUrlPermanent[chainId], STAKE_ENTRY_NAMES_QUERY, { ids })
        for (const item of result?.items ?? [])
          keep(
            chainId,
            item.id,
            (item.metadata?.props ?? []).map((prop) => ({
              label: oneLine(prop?.label),
              value: oneLine(prop?.value),
              type: String(prop?.type ?? ''),
              identifier: Boolean(prop?.isIdentifier),
            })),
          )
        return
      }
      const result = await safeRequest<{
        LItem?: { id: string; props?: any[] | null }[]
      }>(subgraphUrl[chainId], ENTRY_NAMES_QUERY, { ids, chainId })
      for (const item of result?.LItem ?? [])
        keep(
          chainId,
          item.id,
          (item.props ?? []).map((prop) => ({
            label: oneLine(prop?.label),
            value: oneLine(prop?.value),
            type: String(prop?.itemType ?? ''),
            identifier: Boolean(prop?.isIdentifier),
          })),
        )
    }),
  )
  return lines
}

/* ---------- Search ---------- */

/** What a search of the whole history found. */
export interface HistorySearch {
  /** The actions' ids. */
  ids: Set<string>
  /** Chains where there were more than SEARCH_LIMIT. */
  capped: number[]
  /** Chains whose indexer did not answer. */
  failed: number[]
}

/**
 * The address's Standard requests whose entry holds every one of `terms`,
 * asked of the indexer because only the entries shown have been read. A term
 * may also be in the name of the list (`listsWith` answers which), so "usdc
 * tokens" finds a token called USDC on Kleros Tokens.
 */
export const searchHistory = async (
  address: string,
  terms: string[],
  chainIds: number[],
  listsWith: (term: string, chainId: number) => string[],
): Promise<HistorySearch> => {
  const found: HistorySearch = { ids: new Set(), capped: [], failed: [] }
  await Promise.all(
    chainIds.map(async (chainId) => {
      const url = subgraphUrl[chainId]
      if (!url) return
      const result = await safeRequest<{
        LRequest?: { id: string; chainId: number }[]
      }>(url, SEARCH_QUERY, {
        limit: SEARCH_LIMIT,
        where: {
          chainId: { _eq: chainId },
          _and: [
            {
              _or: [
                { requester: { _eq: address } },
                { challenger: { _eq: address } },
              ],
            },
            ...terms.map((term) => {
              const lists = listsWith(term, chainId)
              const named = {
                item: { keywords: { _ilike: likePattern(term) } },
              }
              return lists.length > 0
                ? { _or: [named, { registry_id: { _in: lists } }] }
                : named
            }),
          ],
        },
      })
      if (!result) {
        found.failed.push(chainId)
        return
      }
      const rows = result.LRequest ?? []
      if (rows.length >= SEARCH_LIMIT) found.capped.push(chainId)
      for (const row of rows)
        found.ids.add(`profile-standard-${chainId}-${row.id}`)
    }),
  )
  return found
}

/** The goal badges and their levels (levels.ts) for a scope's figures. */
export const buildBadges = (stats: AddressStats): AddressBadge[] =>
  (
    [
      [
        'librarian',
        'Librarian',
        stats.submissions,
        'submissions',
        'submission',
      ],
      ['sheriff', 'Sheriff', stats.challenges, 'challenges', 'challenge'],
      ['maintainer', 'Maintainer', stats.removals, 'removals', 'removal'],
    ] as const
  ).map(([id, label, count, unit, one]) => {
    const level = badgeLevel(id, count)
    return { id, label, unit, one, earned: level.level > 0, ...level }
  })

export const fetchAddressProfileData = async (
  rawAddress: string,
  readIndex: RegistryIndexReader = readRegistryIndex,
): Promise<AddressProfileData> => {
  const address = normalizeAddress(rawAddress)
  const chainBreakdown: Record<number, AddressStats> = {}
  const activities: ProfileActivity[] = []
  const capped = new Set<number>()
  const failed = new Set<number>()
  // The zero address matches every unchallenged request through the
  // challenger field; none of those rows are its own, so one page is read
  // and no cut applies.
  const isZero = address === ZERO_ADDRESS

  // The registry index (titles, logos) is read in parallel with the profile
  // queries.
  const indexPromise = readIndex()
  // Rejections surface at the await below; this only keeps an early one from
  // being reported as unhandled while the profile queries are still running.
  indexPromise.catch(() => undefined)

  const envioKeys = ['standardRequests']
  const permanentKeys = ['submissions', 'challenges']
  const [envioResults, permanentResults] = await Promise.all([
    Promise.all(
      SUPPORTED_CHAIN_IDS.map(async (chainId) => {
        const url = subgraphUrl[chainId]
        const read = url
          ? await readPages(
              (page) =>
                safeRequest<any>(url, ENVIO_PROFILE_QUERY, {
                  chainId,
                  address,
                  limit: PAGE_ROWS,
                  offset: page * PAGE_ROWS,
                }),
              envioKeys,
              isZero ? 1 : ENVIO_MAX_PAGES,
            )
          : unconfigured(envioKeys)
        return { chainId, ...read }
      }),
    ),
    Promise.all(
      SUPPORTED_CHAIN_IDS.map(async (chainId) => {
        const url = subgraphUrlPermanent[chainId]
        const read = url
          ? await readPages(
              (page) =>
                safeRequest<any>(url, PERMANENT_PROFILE_QUERY, {
                  address,
                  first: PAGE_ROWS,
                  skip: page * PAGE_ROWS,
                }),
              permanentKeys,
              isZero ? 1 : PERMANENT_MAX_PAGES,
            )
          : unconfigured(permanentKeys)
        return { chainId, ...read }
      }),
    ),
  ])

  for (const { chainId, cut, failed: noAnswer } of [
    ...envioResults,
    ...permanentResults,
  ]) {
    if (noAnswer) failed.add(chainId)
    if (cut && !isZero) capped.add(chainId)
  }
  for (const { rows } of envioResults)
    for (const row of rows.standardRequests) {
      const activity = requestToActivity(row, address)
      if (activity) activities.push(activity)
    }
  for (const { chainId, rows } of permanentResults) {
    for (const row of rows.submissions)
      activities.push(permanentSubmissionToActivity(row, chainId))
    for (const row of rows.challenges)
      activities.push(permanentChallengeToActivity(row, chainId))
  }

  const totals = emptyStats()
  for (const chainId of SUPPORTED_CHAIN_IDS)
    chainBreakdown[chainId] = emptyStats()
  for (const activity of activities) {
    if (!chainBreakdown[activity.chainId])
      chainBreakdown[activity.chainId] = emptyStats()
    addStats(chainBreakdown[activity.chainId], countOf(activity))
    addStats(totals, countOf(activity))
  }

  const { registries } = await indexPromise
  const index = new Map(
    registries.map((registry) => [
      `${registry.chainId}:${normalizeAddress(registry.address)}`,
      registry,
    ]),
  )
  for (const activity of activities) {
    const registry = index.get(
      `${activity.chainId}:${activity.registryAddress}`,
    )
    if (!registry) continue
    if (registry.logoURI) activity.registryLogo = registry.logoURI
    if (registry.trustStatus === 'verified') activity.registryVerified = true
    // Stake Curate requests carry no title; the index has the list's own.
    if (registry.title && UNTITLED.test(activity.registryTitle))
      activity.registryTitle = registry.title
  }

  activities.sort((a, b) => b.timestamp - a.timestamp)
  // The rows lead with the entry, so the first pages' names arrive with them:
  // no row there changes its first line after it has painted. The Stake
  // entries are few and are all named here: the indexer's search
  // (searchHistory) covers the Standard ones alone.
  const first = activities.filter(
    (activity, index) =>
      index < NAMED_AT_FIRST || activity.registryKind === 'permanent',
  )
  const lines = await readEntryLines(first, registries)
  for (const activity of first) activity.entry = lines.get(entryKey(activity))

  // "All chains" badges count the mainnets only: a testnet's submissions
  // and challenges are practice, never a level (its own scope still shows
  // its badges, from its own figures).
  const mainnetTotals = emptyStats()
  for (const [chainId, chainStats] of Object.entries(chainBreakdown))
    if (!TESTNET_CHAIN_IDS.includes(Number(chainId)))
      addStats(mainnetTotals, chainStats)

  return {
    address,
    generatedAt: Date.now(),
    stats: totals,
    badges: buildBadges(mainnetTotals),
    activities,
    chainBreakdown,
    cappedChains: [...capped],
    failedChains: [...failed],
  }
}

export const chainName = (chainId: number): string =>
  NETWORKS_INFO[chainId as keyof typeof NETWORKS_INFO]?.name ||
  `Chain ${chainId}`
