import type { EntryLine } from 'utils/entry-name'

export type RegistryKind = 'standard' | 'permanent'
/**
 * What a ruling was issued on. The two kinds of list the app shows, plus
 * the retired Classic lists, which the all-time ledger still counts: their
 * 2020-2022 disputes are part of the protocol's history, so they belong in
 * the all-time figures, and they have no page in this app, so a Classic
 * ruling is never a row, a card or a link (view.ts: scopedRulings filters
 * them out of the feed, and the query reads no list address for them).
 */
export type RulingKind = RegistryKind | 'classic'
export type TrustStatus = 'verified' | 'unverified' | 'unknown'

export interface DashboardRegistry {
  id: string
  address: string
  chainId: number
  kind: RegistryKind
  title: string
  description?: string
  logoURI?: string
  metadataURI?: string
  itemCount: number
  activeCount: number
  pendingCount: number
  disputeCount: number
  bountyWei?: string
  token?: string
  arbitratorExtraData?: string
  metaEvidenceURI?: string
  /** Unix seconds. Exact when read from the factory event, see createdAtExact. */
  createdAt?: number
  /** True when createdAt is the list's creation block, false when it is only its first request. */
  createdAtExact?: boolean
  /** Its latest request, or a Stake list's latest entry or challenge; 0 when it never had one. */
  lastActivityAt?: number
  trustStatus: TrustStatus
  /**
   * Kleros Verified lists: when the list earned the badge, the earliest
   * registration among the chain's lists of lists (unix seconds). Absent for
   * the lists of lists themselves, which grant it.
   */
  verifiedAt?: number
}

export interface DashboardActivity {
  id: string
  chainId: number
  registryAddress: string
  registryTitle: string
  itemID?: string
  /** What names the entry, the address it is about and its logo. */
  entry?: EntryLine
  /**
   * The request's two sides, lowercase. `actor` is who acted: the
   * requester (Standard), the submitter or, on a Stake challenge, the
   * challenger. `secondaryActor` is the other side when the data names it:
   * the challenger of a Standard request, the entry's submitter on an open
   * Stake challenge.
   */
  actor?: string
  secondaryActor?: string
  kind: 'submission' | 'removal' | 'challenge' | 'resolution'
  /** Which request the activity belongs to; drives the outcome wording. */
  requestType?: 'submission' | 'removal'
  /** Court outcome once a dispute is resolved (kind 'resolution'). */
  outcome?: 'kept' | 'registered' | 'removed' | 'rejected' | 'no-ruling'
  disputeID?: string
  /**
   * The request's base deposit in wei (Standard): what a winning
   * challenger takes, on top of getting their own deposit back.
   */
  deposit?: string
  status: string
  timestamp: number
  href: string
}

/**
 * One dispute the court has closed (a ruling, or a refusal to rule), as the
 * all-time ledger reads it: every resolved dispute, paged to the end.
 */
export interface RulingRow {
  /** The id of its card (DashboardActivity.id), e.g. "standard-<request id>". */
  id: string
  chainId: number
  kind: RulingKind
  /** List address, lowercase; empty on a Classic row, which has no page. */
  registry: string
  itemID?: string
  /** Unix seconds. */
  resolvedAt: number
  /** What the ruling did to the request (or to the entry, on Stake lists). */
  outcome: NonNullable<DashboardActivity['outcome']>
  /** The ruling went to the challenger (disputeOutcome "Reject"). */
  challengerWon: boolean
  /**
   * Who challenged, lowercase. Absent when the indexer recorded no
   * challenger (an empty field or the zero address), which says nothing
   * about who won: only the count of different challengers leaves it out.
   */
  challenger?: string
  /**
   * What the winning challenger took, on top of their own deposit back, in
   * the coin's smallest unit: the request's base deposit (Standard) or
   * the entry's stake (Stake). "0" when the challenger did not win.
   */
  bounty: string
  /**
   * Stake lists: the ERC-20 the bounty is paid in, lowercase. A Standard row
   * never sets it and means the chain's own coin; a Stake row always means a
   * token, so absent there means the token was not read — never the chain's
   * coin (scopedBounties keeps that amount in a coin of its own).
   */
  token?: string
}

/** An ERC-20 a Stake bounty is paid in, read on chain (or known). */
export interface TokenInfo {
  symbol: string
  decimals: number
}

/** An unresolved Standard request nobody has challenged. */
export interface UnchallengedRow {
  id: string
  /** List address, lowercase. */
  registry: string
  /** Unix seconds. */
  submittedAt: number
  /** Base deposit in wei. */
  deposit: string
}

export interface DashboardUser {
  address: string
  chainId: number
  chains: Record<
    number,
    {
      activity: number
      submissions: number
      removals: number
      challenges: number
      /** Challenges the court has ruled on (or refused to). */
      decidedChallenges: number
      successfulChallenges: number
      lastActiveAt: number
    }
  >
  submissions: number
  removals: number
  challenges: number
  decidedChallenges: number
  successfulChallenges: number
  /** Requests plus challenges (a won challenge is not counted again). */
  activity: number
  lastActiveAt: number
}

/** One UTC day of request activity (the 30-day window, all chains). */
export interface DashboardDay {
  /** Unix seconds at 00:00 UTC */
  day: number
  /** Requests made that day. */
  submissions: number
  removals: number
  /** Challenges made that day, whenever the request was made. */
  challenges: number
}

export interface DashboardData {
  generatedAt: number
  /** Chains where a query failed or timed out: their figures are partial. */
  failedChains: number[]
  /**
   * Chains whose lists did not load (the Standard or the Stake
   * read): their lists and entry counts are missing, not zero.
   */
  listFailedChains?: number[]
  /** Start of the 30-day window (unix seconds, 00:00 UTC of the first day). */
  since: number
  /** Daily requests over the window, oldest first; the last day is today so far. */
  series: DashboardDay[]
  /** The same series per chain id. */
  seriesByChain: Record<number, DashboardDay[]>
  /** True when the 30-day page budget was exhausted on some chain. */
  seriesTruncated: boolean
  registries: DashboardRegistry[]
  /** Latest requests per chain (and Stake submissions), newest first, whatever their state. */
  activities: DashboardActivity[]
  /** Unresolved requests nobody has challenged, newest first (cards only: capped per chain). */
  unchallenged: DashboardActivity[]
  /** Per chain: unresolved requests with no challenge, and whether the count hit the query cap. */
  unchallengedCount: Record<number, { count: number; capped: boolean }>
  /** Per chain: every unresolved request with no challenge (up to the count's cap). */
  unchallengedRows: Record<number, UnchallengedRow[]>
  /**
   * Per chain, each list's challenge period in seconds, read on chain (the
   * indexers do not store it), by lowercase list address. A chain is absent
   * when its periods were not read (the landing page skips them) or the
   * read ran out of time; a list is absent when its period did not load.
   */
  challengePeriods: Record<number, Record<string, number>>
  /**
   * Per chain, the cards of the requests whose challenge window closes
   * soonest (still open when the data loaded), closing order. Present only
   * when every period on the chain loaded and the cards were read.
   */
  closingSoon: Record<number, DashboardActivity[]>
  /**
   * The cards (with the entry's identifiers) of the newest rulings per
   * chain, newest first; older ones load on demand (loadRulingCards).
   */
  decided: DashboardActivity[]
  /**
   * Per chain, every dispute the court has closed, all time, newest first.
   * A chain is absent when its ledger did not load in full.
   */
  rulings: Record<number, RulingRow[]>
  /** Per chain: the ledger stopped at its page limit (counts are lower bounds). */
  rulingsCapped: Record<number, boolean>
  /**
   * Per chain, the retired Classic lists' entry history: how many lists and
   * how many entries they hold, summed from their `numberOfItems` and
   * nothing else (no address is read, so no Classic list can become a row).
   * `capped` when that read came back a full page, which makes the entries a
   * lower bound. A chain is absent when its main query did not load.
   */
  classicEntries: Record<
    number,
    { lists: number; entries: number; capped: boolean }
  >
  /** Stake bounty tokens by "<chainId>:<token address>". */
  tokens: Record<string, TokenInfo>
  /** Every dispute open right now (disputed and not yet resolved). */
  openDisputes: DashboardActivity[]
  /** Per chain: the open-dispute read hit its row limit. */
  openDisputesCapped: Record<number, boolean>
  users: DashboardUser[]
}
