import React, { useEffect, useMemo, useState } from 'react'
import styled from 'styled-components'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import useDocumentHead from 'hooks/use-document-head'
import useNow from 'hooks/use-now'
import { ipfsImageUrl } from 'utils/ipfs-parse'
import { formatAgo, formatDuration } from 'utils/time'
import { SiteSearchField } from 'components/layout/site-search'
import AddressPicture from 'components/address-picture'
import {
  Button,
  ButtonLink,
  HeroStatement,
  Page,
  SegmentedControl,
  SkeletonBlock,
  Small,
  Surface,
  VisuallyHidden,
  truncateMiddle,
} from 'components/curate/primitives'
import { ActivityWave } from 'components/curate/motion/activity-wave'
import { LaneBar } from 'components/curate/lane-bar'
import { reveal } from 'components/curate/motion/reveal'
import RotatingWord from 'components/curate/rotating-word'
import { getNativeCurrency } from 'config/chains'
import {
  completeChallengeWindows,
  readActivityHistory,
  fetchDashboardData,
  fetchTestnetDashboardData,
  loadRulingCards,
} from './data'
import {
  DASHBOARD_QUERY_KEY,
  dashboardRefreshIn,
  DASHBOARD_STALE_MS,
  TESTNET_DASHBOARD_QUERY_KEY,
  isLiveLoad,
} from './query'
import { useMediaQuery } from 'pages/guide/hooks'
import { useSavedLoadsReady } from './saved-load'
import { useUsdPrices } from './use-usd-prices'
import { readTransit, totalInDollars } from './transit'
import {
  LiveBoard,
  RULINGS_STEP,
  firstRulings,
  type RulingsView,
} from './board'
import { ReadersStrip } from 'components/curate/readers-strip'
import { SubmitChooser } from 'components/curate/submit-chooser'
import { HeroFigures, HoldFigures } from './figures'
import { ListsTable } from './lists-table'
import { useCurateRewards } from './rewards'
import type { OpenListChip } from './board-rows'
import { LoadStateLine, loadState } from './load-state'
import type {
  DashboardActivity,
  DashboardData,
  DashboardRegistry,
  RulingRow,
} from './types'
import {
  TESTNET_CHAIN_IDS,
  buildBoard,
  scopeChains,
  chainInfo,
  formatUnits,
  rulingCard,
  scopedChallengeRecord,
  scopedFigures,
  scopedRulings,
  scopedSeries,
  scopedWins,
  historySeries,
  curatorsSince,
  RANGE_OPTIONS,
  rangeStart,
  type ChartRange,
  toAmount,
  windowsPending,
  type ChainFilter,
  type DashboardCard,
} from './view'

/*
 * Dashboard: the statement, the ways in and the money (figures.tsx); who reads
 * the lists; how much they hold, over time, with the curators behind it; the
 * lists (lists-table.tsx); and what is happening on them now (board.tsx). Every figure comes from
 * the indexers or the chain, and one that is not whole is left out rather
 * than shown low.
 *
 * The first screen answers a newcomer (what is this, is it used, what is in
 * it for me) and gives a returning reader the search and the queue at once.
 */

const integer = new Intl.NumberFormat('en-US')
const formatInt = (value: number) => integer.format(Math.round(value))
const plural = (value: number, one: string, many: string) =>
  `${formatInt(value)} ${value === 1 ? one : many}`

const RANGE_WORDS: Record<ChartRange, string> = {
  '30d': 'per day over the last 30 days, today so far included',
  '6m': 'per week over the last 6 months, this week so far included',
  '1y': 'per week over the last year, this week so far included',
  '3y': 'per month over the last 3 years, this month so far included',
}

/** What one point of the chart counts, over its legend. */
const RANGE_STEP: Record<ChartRange, string> = {
  '30d': 'Per day',
  '6m': 'Per week',
  '1y': 'Per week',
  '3y': 'Per month',
}

/** The time the top curators are counted over, under their heading. */
const RANGE_LAST: Record<ChartRange, string> = {
  '30d': 'Last 30 days',
  '6m': 'Last 6 months',
  '1y': 'Last year',
  '3y': 'Last 3 years',
}

/** Curators beside the chart: few, so the panel keeps the chart's height. */
const TOP_CURATORS = 5

/** A logo, on the IPFS gateway only (ipfsImageUrl says why). */
const mediaUrl = (uri?: string | null): string | null =>
  ipfsImageUrl(uri) ?? null

/* ---------- Hero ---------- */

/*
 * The statement and the ways in on the left, the money on the right. In one
 * column the money follows them, in a row.
 */
const Hero = styled.section`
  display: grid;
  /* The sums start on the line "Top curators" starts on in the panel below. */
  grid-template-columns: minmax(0, 1fr) 292px;
  align-items: center;
  gap: 40px;
  padding: 8px 0 48px;

  @media (max-width: 1100px) {
    grid-template-columns: minmax(0, 1fr) 280px;
    gap: 24px;
  }

  @media (max-width: 1000px) {
    grid-template-columns: minmax(0, 1fr);
    gap: 36px;
    padding: 0 0 36px;
  }

  @media (max-width: 560px) {
    gap: 28px;
    padding-bottom: 28px;
  }
`

const Say = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  min-width: 0;

  > * {
    ${reveal}
  }
`

/*
 * The title names both ways in, one per line: the first runs through examples
 * of what can be verified (RotatingWord, HERO_WORDS) and rests on "anything";
 * the accent marks that word and "earn". Two lines, because the changing word
 * would push whatever followed it sideways.
 */
const Headline = styled(HeroStatement)`
  font-size: clamp(36px, 3.4vw + 15px, 66px);
  line-height: 1.04;

  > [data-line] {
    display: block;
    text-wrap: balance;
  }

  > [data-line='first'] {
    white-space: nowrap;
  }
`

/*
 * The examples the headline runs through, once: the kinds of entry the
 * largest lists hold first, then a wider one, resting on "anything".
 */
const HERO_WORDS = [
  'tokens',
  'contracts',
  'domains',
  'addresses',
  'markets',
  'documents',
  'anything',
] as const

const Lede = styled.p`
  margin: 20px 0 0;
  max-width: 60ch;
  color: var(--color-muted);
  font-size: 17px;
  line-height: 27px;
  text-wrap: pretty;

  @media (max-width: 560px) {
    margin-top: 16px;
    font-size: 16px;
    line-height: 25px;
  }
`

const HeroSearch = styled(SiteSearchField)`
  max-width: 560px;
  margin-top: 28px;

  @media (max-width: 560px) {
    margin-top: 22px;
  }
`

const Actions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 24px;

  /* A phone keeps the two ways to take part: the lists follow below and are
     in its menu. */
  @media (max-width: 560px) {
    flex-wrap: nowrap;
    width: 100%;

    > * {
      flex: 1 1 auto;
      padding: 0 14px;
      white-space: nowrap;
    }

    > [data-browse] {
      display: none;
    }
  }

  @media (max-width: 359px) {
    gap: 8px;

    > * {
      padding: 0 8px;
    }
  }
`

/*
 * How much the lists hold and how it moves: the entries, the chart under
 * them, and beside it, behind a hairline, the top curators over the chart's
 * range. Below 900px they stack.
 */
const Featured = styled(Surface)`
  display: grid;
  margin-bottom: 28px;
  grid-template-columns: minmax(0, 1fr) 320px;
  padding: 26px 28px 20px;
  ${reveal}

  @media (max-width: 1100px) {
    grid-template-columns: minmax(0, 1fr) 300px;
    padding: 24px 24px 18px;
  }

  @media (max-width: 900px) {
    grid-template-columns: minmax(0, 1fr);
  }

  @media (max-width: 720px) {
    padding: 20px 16px 16px;
  }
`

const FeaturedMain = styled.div`
  display: flex;
  flex-direction: column;
  min-width: 0;
`

/* How current the page is, said before its first figure. */
const Freshness = styled(LoadStateLine)`
  margin: 0 0 14px;
`

const CuratorsAside = styled.section`
  display: flex;
  flex-direction: column;
  min-width: 0;
  margin-left: 28px;
  padding-left: 28px;
  border-left: 1px solid var(--glass-border);

  /* A curator's counts stay on one line under the bar. */
  a [data-counts] {
    overflow: hidden;
    font-size: 12px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  @media (max-width: 1100px) {
    margin-left: 22px;
    padding-left: 22px;
  }

  @media (max-width: 900px) {
    margin: 20px 0 0;
    padding: 20px 0 0;
    border-left: 0;
    border-top: 1px solid var(--glass-border);
  }
`

/* A curator's bar, under the address. */
const CuratorBar = styled.span`
  display: block;
  margin: 6px 0 4px;
`

/* The chart's head: what each point counts, the two series and the range. */
const ChartHead = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 16px;
  margin: 26px 0 10px;

  @media (max-width: 560px) {
    margin-top: 22px;
  }
`

const SeriesLegend = styled.ul`
  display: flex;
  gap: 18px;
  margin: 0;
  padding: 0;
  color: var(--color-muted);
  font-size: 13px;
  line-height: 18px;
  list-style: none;

  li {
    display: inline-flex;
    align-items: center;
    gap: 7px;
  }

  i {
    width: 8px;
    height: 8px;
    border-radius: 999px;
  }
`

/*
 * The curators' rows share what the panel has beyond their own height, each
 * at most 88px tall: a short list keeps its rows near their size and leaves
 * the rest under them rather than spread rows apart.
 */
const CuratorList = styled.div`
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  margin-top: 6px;

  > a {
    flex: 1 0 auto;
    max-height: 88px;
  }

  /* A phone is read one row after another: fewer before what follows. */
  @media (max-width: 560px) {
    > a:nth-child(n + 4) {
      display: none;
    }

    > a:nth-child(3) {
      border-bottom: 0;
    }
  }
`

/* The two columns and the time each covers, said once. */
const CuratorsHead = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 4px 12px;
  color: var(--color-faint);
  font-size: 12px;
  line-height: 18px;

  h2 {
    margin: 0;
    color: var(--color-text);
    font-size: 14px;
    line-height: 20px;
    font-weight: 500;
  }

  > :last-child:not(:first-child) {
    text-align: right;
  }

  strong {
    display: block;
    color: var(--color-muted);
    font-weight: 400;
    line-height: 20px;
  }
`

const CuratorRow = styled(Link)`
  display: grid;
  grid-template-columns: 32px minmax(0, 1fr) auto;
  align-items: center;
  gap: 14px;
  padding: 11px 0;
  border-bottom: 1px solid var(--glass-border);
  color: inherit;
  text-decoration: none;

  &:last-child {
    border-bottom: 0;
  }

  &:hover strong {
    color: var(--color-primary);
  }

  strong {
    display: block;
    color: var(--color-text);
    font-family: var(--font-mono);
    font-size: 13px;
    font-weight: 500;
  }
`

/* The curator's place, over the chart's range. */
const Rank = styled.span`
  margin-right: 8px;
  color: var(--color-faint);
  font-family: var(--font-figure);
  font-variant-numeric: tabular-nums;
`

/* A curator's bounties won, all time. */
const Won = styled.span`
  min-width: 20px;
  color: var(--color-text);
  font-family: var(--font-figure);
  font-size: 15px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  text-align: right;
  white-space: nowrap;

  &[data-none] {
    color: var(--color-faint);
    font-weight: 400;
  }
`

const EmptyNote = styled.p`
  margin: 12px 0 0;
  color: var(--color-muted);
  font-size: var(--fs-small);
  line-height: var(--lh-small);
`

const ChartEmpty = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  height: 200px;
  border-top: 1px solid var(--glass-border);
  color: var(--color-muted);
  font-size: var(--fs-small);
`

/** A board row with its list's logo, best known name and trust seal. */
const withRegistry = (
  card: DashboardCard,
  lists: Map<string, DashboardRegistry>,
): DashboardCard => {
  const registry = lists.get(`${card.chainId}:${card.registryAddress}`)
  // An entry of a list of lists is itself a list: its title names it.
  const name = card.entry?.name
  const itself =
    name?.value &&
    lists.get(`${name.chainId ?? card.chainId}:${name.value.toLowerCase()}`)
  return {
    ...card,
    entry:
      itself && itself.title
        ? { ...card.entry, name: { ...name, list: itself.title } }
        : card.entry,
    registry:
      registry?.title || card.registry || truncateMiddle(card.registryAddress),
    logo: mediaUrl(registry?.logoURI),
    verified: registry?.trustStatus === 'verified',
  }
}

/**
 * "30 xDAI": what the challenger won on a ruling, when they won. The ledger's
 * amount goes through the same guard as every other indexer amount (toAmount:
 * a malformed one is no amount rather than a crash in this render), and a
 * win that paid nothing has no label: a list that asks no base deposit, or a
 * Stake entry with no stake, leaves no bounty to take, so the row shows only
 * the ruling and its age rather than "0 xDAI".
 */
const bountyLabel = (
  row: RulingRow,
  tokens: DashboardData['tokens'],
): string | undefined => {
  if (!row.challengerWon) return undefined
  const coin = row.token
    ? tokens[`${row.chainId}:${row.token}`]
    : getNativeCurrency(row.chainId)
  if (!coin) return undefined
  const amount = toAmount(row.bounty)
  if (amount === 0n) return undefined
  return `${formatUnits(amount, coin.decimals)} ${coin.symbol}`
}

const Dashboard = () => {
  useDocumentHead(
    'Kleros Curate',
    'Browse Kleros Curate lists, follow entries in a challenge window or in court, and earn by challenging entries that break a list policy.',
  )
  // Always every mainnet (round 7: "just leave all chain and hide the
  // possibility of browsing per chain for now"). The scopes stay wired
  // through the page, so the chain switch can come back.
  const chain: ChainFilter = 'all'
  // The chart opens on six months (round 16: "the standard timeframe
  // should be 6m"); 30 days is one click away.
  const [range, setRange] = useState<ChartRange>('6m')
  const now = useNow(30_000)
  const [choosing, setChoosing] = useState(false)
  // Beside the curators the chart takes their height; alone, a phone's.
  const chartHeight = useMediaQuery('(max-width: 900px)') ? 232 : 286

  // Every scope is either the mainnets ("All chains" or one of them) or the
  // Sepolia testnet alone: the testnet is its own load, read only when chosen.
  const testnetScope = chain !== 'all' && TESTNET_CHAIN_IDS.includes(chain)
  const loadKey = testnetScope
    ? TESTNET_DASHBOARD_QUERY_KEY
    : DASHBOARD_QUERY_KEY
  // A load saved by an earlier page load is looked up first (saved-load.ts).
  const savedReady = useSavedLoadsReady()
  const query = useQuery({
    queryKey: loadKey,
    queryFn: testnetScope ? fetchTestnetDashboardData : fetchDashboardData,
    enabled: savedReady,
    staleTime: DASHBOARD_STALE_MS,
    refetchInterval: dashboardRefreshIn,
    // Back from another tab: refresh only a load older than the stale time.
    refetchOnWindowFocus: true,
  })
  const data = query.data
  const loading = query.isLoading || !data

  /*
   * When a load could not place every challenge window in time (a slow or
   * failing node), read them once more on its own, outside the load's
   * budget, and fill the result into the dashboard's data: the guide's
   * live figure reads the same query.
   */
  const queryClient = useQueryClient()
  const windowsMissing =
    !!data &&
    Object.keys(data.unchallengedRows ?? {}).some((chainId) =>
      windowsPending(data, Number(chainId)),
    )
  const windowsRetry = useQuery({
    queryKey: ['curateDashboardWindows', data?.generatedAt],
    queryFn: async () => {
      if (!data) return false
      const next = await completeChallengeWindows(data)
      queryClient.setQueryData<DashboardData>(loadKey, (current) =>
        current?.generatedAt === data.generatedAt ? next : current,
      )
      return true
    },
    enabled: windowsMissing,
    staleTime: Infinity,
    retry: false,
  })
  const checkingWindows = windowsMissing && windowsRetry.isFetching

  const chains = useMemo(() => scopeChains(chain), [chain])
  // The history since the 3Y range's start, kept across page loads (data.ts
  // readActivityHistory): Top curators and the chart over 6M, 1Y and 3Y,
  // which the page opens on. It is read alongside the page's own load, not
  // after it: its pages travel in requests of their own (the indexer's
  // background lane), so they never hold the load back, and the chart no
  // longer waits for the two one after the other. Not retried as a whole:
  // each failed page was already asked twice, and a retry would walk every
  // page again on the indexer's shared limit.
  const history = useQuery({
    queryKey: ['dashboardHistory', chains.join(',')],
    queryFn: () => readActivityHistory(chains),
    enabled: savedReady,
    staleTime: 30 * 60_000,
    retry: false,
  })
  // Everything paid in to a list, all time, at today's prices (round 15:
  // "this number can be smashed also somewhere in the dashboard"; round 19:
  // in the Self-sustaining mechanism). Its own query, read alongside the
  // main load (in the indexer's background lane, as the history): never in
  // the saved load, whose prices would be repainted a day old
  // (use-usd-prices.ts). The coin totals are kept across page loads
  // (transit.ts readTransit) and priced again on every read; a token the
  // load has not named yet is read by totalInDollars. Never on a testnet,
  // whose coins have no price.
  const transit = useQuery({
    queryKey: ['dashboardTransit', chains.join(',')],
    queryFn: async () => {
      const read = await readTransit(chains)
      const known = queryClient.getQueryData<DashboardData>(loadKey)?.tokens
      return {
        usd: await totalInDollars(Object.values(read.totals), known),
        requests: read.requests,
      }
    },
    enabled: savedReady && !testnetScope,
    staleTime: 10 * 60_000,
    // The coin totals are kept (readTransit), so a retry reads prices again,
    // not the indexer's pages.
    retry: 1,
  })
  // Links to Browse keep the page's scope. "All chains" is Browse's own
  // default, no `chain` parameter (DESIGN.md, Data rules): spelled out as
  // ?chain=1,100 it read as a custom choice of two chains there.
  const browseHref = (params = '') => {
    const query = [params, chain === 'all' ? '' : `chain=${chain}`]
      .filter(Boolean)
      .join('&')
    return query ? `/browse?${query}` : '/browse'
  }
  const scoped = useMemo(
    () => (data?.registries ?? []).filter((r) => chains.includes(r.chainId)),
    [data, chains],
  )
  // Browse's Stake lists in scope, when there are any: they never close to
  // challenge, so the board's Submissions column points there under its rows.
  const stakeHref = scoped.some((registry) => registry.kind === 'permanent')
    ? browseHref('trust=all&kind=permanent')
    : undefined
  // The PNK Kleros has paid curators of its lists, under the same rows: only
  // while the board's scope holds the chain they were paid for, as every
  // figure on the page describes that scope.
  const allRewards = useCurateRewards()
  const rewards = allRewards?.chainIds.some((id) => chains.includes(id))
    ? allRewards
    : undefined
  /** Every figure on the page describes the same scope. */
  const figures = useMemo(
    () => (data ? scopedFigures(data, chains, now) : undefined),
    [data, chains, now],
  )

  // Every list by chain and address: rows wear its logo, name and seal.
  const lists = useMemo(
    () =>
      new Map(
        (data?.registries ?? []).map((registry) => [
          `${registry.chainId}:${registry.address}`,
          registry,
        ]),
      ),
    [data],
  )

  const board = useMemo(() => {
    if (!data)
      return {
        open: [],
        openLists: [] as OpenListChip[],
        live: [],
        nextClose: undefined,
      }
    const withList = (cards: DashboardCard[]) =>
      cards.map((card) => withRegistry(card, lists))
    const built = buildBoard(data, now, chains)
    return {
      open: withList(built.open),
      nextClose: built.nextClose,
      // Each list's own page, filtered to its open requests, oldest first.
      openLists: built.openLists.map((list) => {
        const registry = lists.get(`${list.chainId}:${list.registry}`)
        return {
          key: `${list.chainId}:${list.registry}`,
          title: registry?.title || truncateMiddle(list.registry),
          logo: mediaUrl(registry?.logoURI),
          count: list.count,
          deposits: list.deposits,
          href: `/tcr/${list.chainId}/${list.registry}?submitted=true&removalRequested=true&oldestFirst=true`,
        }
      }),
      live: withList(built.live),
    }
  }, [data, now, chains, lists])

  /**
   * The self-sustaining mechanism, all time, in the page's scope: how rarely a
   * request is challenged at all, how the court ruled when one was, and the
   * bounties the challengers took. The entries ever curated and the bounties
   * count the retired Classic lists too (round 4: "only for this"), and the
   * panel's own line names them; the court's share is taken on the rulings
   * the Disputes panel below can list, so the two read the same count.
   */
  const record = useMemo(
    () => (data ? scopedChallengeRecord(data, chains) : undefined),
    [data, chains],
  )

  /*
   * What those bounties and the collateral open now are worth in dollars,
   * from a Chainlink feed on each coin's own chain. Its own query, never part
   * of the load: the load is saved to IndexedDB and repainted on the next
   * visit, and a price repainted a day later would be a figure stating
   * something nobody read. The bounties won and the collateral open now take
   * it (the collateral twice: in the head of "Open to challenge", and in the
   * hero's "Up for grabs now"), and the two coin lists it covers are the
   * only coins it asks about; with a coin it cannot price both
   * show the coins' amounts. `pricesSettled` holds those as
   * skeletons for the first read (at most a moment), so a figure that is
   * about to lead with dollars never paints its coin amount large first.
   */
  const { prices: usdPrices, settled: pricesSettled } = useUsdPrices({
    chains,
    coins: record?.coins,
    deposits: figures?.inWindowDeposits,
  })

  /*
   * Rulings, all time: the ledger orders every one of them; the rows shown
   * take the entry's identifiers from the cards the load read, and "show
   * more" reads the cards of the next ones. The rows are the ones a reader
   * can open — scopedRulings leaves the retired Classic lists' rulings out,
   * since they have no page — and the Disputes tally counts exactly those,
   * so "show more" can always reach the number beside it.
   */
  const rulingsFirst = firstRulings(board.live.length)
  const [rulingsShown, setRulingsShown] = useState(rulingsFirst)
  const rulingsExpanded = rulingsShown > rulingsFirst
  useEffect(() => setRulingsShown(rulingsFirst), [chain, rulingsFirst])
  const rulingRows = useMemo(
    () => (data ? scopedRulings(data, chains) : []),
    [data, chains],
  )
  const shownRows = rulingRows.slice(0, rulingsShown)
  const [extraCards, setExtraCards] = useState<
    Record<string, DashboardActivity>
  >({})
  const baseCards = useMemo(
    () => new Map((data?.decided ?? []).map((card) => [card.id, card])),
    [data],
  )
  const cardOf = (id: string) => baseCards.get(id) ?? extraCards[id]
  const missingRows = shownRows.filter((row) => !cardOf(row.id))
  const rulingCards = useQuery({
    queryKey: ['curateRulingCards', missingRows.map((row) => row.id)],
    queryFn: () => loadRulingCards(missingRows),
    enabled: missingRows.length > 0,
    staleTime: Infinity,
    retry: 1,
  })
  useEffect(() => {
    const loaded = rulingCards.data
    if (!loaded?.length) return
    setExtraCards((previous) => {
      const next = { ...previous }
      for (const card of loaded) next[card.id] = card
      return next
    })
  }, [rulingCards.data])

  const rulings: RulingsView = {
    cards: shownRows.map((row) =>
      withRegistry(
        rulingCard(
          row,
          now,
          cardOf(row.id),
          bountyLabel(row, data?.tokens ?? {}),
        ),
        lists,
      ),
    ),
    pending: new Set(
      rulingCards.isFetching ? missingRows.map((row) => row.id) : [],
    ),
    // The rulings this panel can list (Standard and Stake), round 4's "only
    // for this": Classic counts in the self-sustaining bounties and entries
    // alone, so the tally here is a number "show more" can reach, and the
    // same count the court's share there is taken on.
    total: rulingRows.length,
    capped: chains.some((chainId) => data?.rulingsCapped?.[chainId]),
    partial: !!data && chains.some((chainId) => !data.rulings?.[chainId]),
    onMore:
      rulingsShown < rulingRows.length
        ? () => setRulingsShown((shown) => shown + RULINGS_STEP)
        : undefined,
    onFewer: rulingsExpanded ? () => setRulingsShown(rulingsFirst) : undefined,
  }

  const series = useMemo(
    () => (data ? scopedSeries(data, chains) : []),
    [data, chains],
  )

  /*
   * Top curators over the chart's range (round 8: the date filter is for
   * both), ranked by what their row shows: requests made plus challenges
   * made. Their bounties won are all time, from the rulings ledger.
   */
  const wins = useMemo(
    () => (data ? scopedWins(data, chains) : new Map<string, number>()),
    [data, chains],
  )
  const winsKnown = !!data && chains.every((chainId) => data.rulings?.[chainId])
  const curators = useMemo(() => {
    // The chart's range (round 8): 30 days from the page's own load, the
    // longer ranges from the history, from the first bucket's start.
    const rows =
      range === '30d'
        ? (data?.users ?? []).map((user) => {
            let requests = 0
            let challenges = 0
            let lastActiveAt = 0
            for (const [id, stats] of Object.entries(user.chains)) {
              if (!chains.includes(Number(id))) continue
              requests += stats.submissions + stats.removals
              challenges += stats.challenges
              lastActiveAt = Math.max(lastActiveAt, stats.lastActiveAt)
            }
            return { address: user.address, requests, challenges, lastActiveAt }
          })
        : history.data
          ? curatorsSince(history.data.events, rangeStart(range, now), chains)
          : []
    return rows
      .map((row) => ({
        ...row,
        won: wins.get(row.address.toLowerCase()) ?? 0,
      }))
      .filter((row) => row.requests + row.challenges > 0)
      .sort(
        (a, b) =>
          b.requests + b.challenges - (a.requests + a.challenges) ||
          b.lastActiveAt - a.lastActiveAt,
      )
      .slice(0, TOP_CURATORS)
  }, [range, data, history.data, chains, wins, now])
  const curatorsPending = range !== '30d' && !history.data
  // The top curator's activity: every curator's bar is measured against it.
  const curatorScale = Math.max(
    1,
    ...curators.map((row) => row.requests + row.challenges),
  )

  // The chart: the load's own 30 days, or the history in weeks or months.
  const chart = useMemo(() => {
    if (range === '30d')
      return {
        starts: series.map((d) => d.day),
        up: series.map((d) => d.submissions + d.removals),
        down: series.map((d) => d.challenges),
        unit: 'day' as const,
      }
    if (!history.data) return undefined
    return historySeries(history.data.events, range, now)
  }, [range, series, history.data, now])
  const chartLabels = useMemo(
    () =>
      (chart?.starts ?? []).map((start) =>
        new Intl.DateTimeFormat(
          'en-GB',
          chart?.unit === 'month'
            ? { month: 'short', year: '2-digit', timeZone: 'UTC' }
            : { day: 'numeric', month: 'short', timeZone: 'UTC' },
        ).format(new Date(start * 1000)),
      ),
    [chart],
  )
  const chartRequests = chart?.up.reduce((sum, value) => sum + value, 0) ?? 0
  const chartChallenges =
    chart?.down.reduce((sum, value) => sum + value, 0) ?? 0

  /*
   * Chains in this scope whose lists did not load (an indexer refused or
   * timed out): their lists, entries and requests are missing, not zero, so
   * the figures built on them read "—" rather than a low count, as on
   * Browse. With no list in scope at all, the indexers did not answer.
   */
  const listsMissing = (data?.listFailedChains ?? []).filter((id) =>
    chains.includes(id),
  )
  const figuresUnknown = listsMissing.length > 0
  const missingNames = listsMissing
    .map((id) => chainInfo(id)?.name ?? String(id))
    .join(' and ')
  const unanswered = figuresUnknown && scoped.length === 0

  // Chains in this scope whose indexer did not answer: their figures are missing.
  const partialChains = (data?.failedChains ?? []).filter((id) =>
    chains.includes(id),
  )
  const partialNames = partialChains
    .map((id) => chainInfo(id)?.name)
    .filter(Boolean)
    .join(' and ')
  // The load refreshes every few minutes while on screen; one older than
  // that (the tab was in the background), or one whose refresh failed, is
  // shown as such, not as live. Nothing is called live before a load.
  const current = loadState({
    loaded: !!data,
    failed: query.isError,
    unanswered,
    partial: partialChains.length > 0,
    live: !!data && isLiveLoad(data.generatedAt, now),
  })
  const updated =
    data && partialChains.length === 0
      ? `updated ${formatAgo(Math.floor(data.generatedAt / 1000), now)}`
      : undefined

  const reviewHref = '/review'
  // The page's way in: the queue when there is one, the lists otherwise.
  const openNow = figures?.windowsKnown ? figures.inWindow : undefined
  const closing = openNow ? board.nextClose : undefined
  const freshness = (
    <Freshness
      state={current}
      refreshing={query.isFetching}
      partialNames={partialNames}
      updated={updated}
    />
  )
  // The lists' own column says what the board says: what can be challenged.
  const openCounts = useMemo(
    () =>
      openNow === undefined
        ? undefined
        : new Map(board.openLists.map((list) => [list.key, list.count])),
    [openNow, board.openLists],
  )

  return (
    <Page>
      <Hero>
        <Say>
          {freshness}
          <Headline style={{ ['--i' as string]: 0 }}>
            {/* Read once, whole: the changing word is for the eye only. */}
            <VisuallyHidden>
              Verify tokens, contracts, domains and more, or earn by keeping
              lists clean.
            </VisuallyHidden>
            <span aria-hidden data-line="first">
              Verify{' '}
              <em>
                <RotatingWord words={HERO_WORDS} suffix="," />
              </em>
            </span>{' '}
            <span aria-hidden data-line="second">
              or <em>earn</em> by keeping lists clean.
            </span>
          </Headline>
          <Lede style={{ ['--i' as string]: 1 }}>
            Curate verifies anything, at scale. Built to let good actors win:
            they get verified, or they get the bounty if they spot wrong
            entries.
          </Lede>
          <HeroSearch placeholder="Search tokens, addresses, domains, lists" />
          <Actions style={{ ['--i' as string]: 3 }}>
            <Button
              type="button"
              $variant="primary"
              onClick={() => setChoosing(true)}
            >
              Submit an entry
            </Button>
            {openNow !== 0 && (
              <ButtonLink to={reviewHref} $variant="secondary">
                Review open entries
              </ButtonLink>
            )}
            <ButtonLink to={browseHref()} $variant="secondary" data-browse="">
              Browse lists
            </ButtonLink>
          </Actions>
        </Say>
        <HeroFigures
          figures={figures}
          record={record}
          prices={usdPrices}
          pricesSettled={pricesSettled}
          transit={transit.data}
          transitFailed={testnetScope || transit.isError}
          reviewHref={reviewHref}
        />
      </Hero>

      <ReadersStrip />

      <Featured
        $featured
        $padding="none"
        aria-label="Kleros Curate in figures"
        style={{ ['--i' as string]: 4 }}
      >
        <FeaturedMain>
          <HoldFigures
            figures={figures}
            unknown={figuresUnknown}
            record={record}
            closesIn={
              closing === undefined
                ? undefined
                : formatDuration(Math.max(0, closing - now))
            }
            verifiedHref={browseHref('trust=verified')}
            reviewHref={reviewHref}
          />
          {/* The range sets the chart and the curators beside it. */}
          <ChartHead>
            <SeriesLegend aria-label="Chart series">
              <li>{RANGE_STEP[range]}</li>
              <li>
                <i style={{ background: 'var(--color-primary)' }} aria-hidden />
                Requests
              </li>
              <li>
                <i
                  style={{ background: 'var(--status-contested)' }}
                  aria-hidden
                />
                Challenges
              </li>
            </SeriesLegend>
            <SegmentedControl<ChartRange>
              ariaLabel="Activity range"
              size="sm"
              value={range}
              onChange={setRange}
              options={RANGE_OPTIONS}
            />
          </ChartHead>
          {loading || !chart ? (
            history.isError && range !== '30d' ? (
              <ChartEmpty>The history did not load</ChartEmpty>
            ) : (
              <SkeletonBlock $height={`${chartHeight}px`} />
            )
          ) : chartRequests + chartChallenges === 0 ? (
            <ChartEmpty>
              {partialNames
                ? `${partialNames} requests did not load`
                : 'No requests in this range'}
            </ChartEmpty>
          ) : (
            <ActivityWave
              key={`${chains.join('-')}-${range}`}
              height={chartHeight}
              labels={chartLabels}
              up={chart.up}
              down={chart.down}
              upLabel="Requests"
              downLabel="Challenges"
              partialLast
              live={current === 'live'}
              ariaLabel={`Requests and challenges ${RANGE_WORDS[range]}: ${formatInt(
                chartRequests,
              )} requests, ${formatInt(chartChallenges)} challenges`}
            />
          )}
          {range === '30d' && data?.seriesTruncated && (
            <Small $faint>
              Some chains had more requests than this view loads; their earliest
              days may be undercounted.
            </Small>
          )}
          {range !== '30d' && history.data?.truncated && (
            <Small $faint>
              Some chains had more requests than this view loads; their earliest{' '}
              {range === '3y' ? 'months' : 'weeks'} may be undercounted.
            </Small>
          )}
        </FeaturedMain>
        <CuratorsAside aria-label="Top curators">
          <CuratorsHead>
            <div>
              <h2>Top curators</h2>
              {RANGE_LAST[range]}
            </div>
            {!loading && curators.length > 0 && (
              <div title="Challenges the court ruled for them">
                <strong>Bounties won</strong>
                All time
              </div>
            )}
          </CuratorsHead>
          {loading || (curatorsPending && !history.isError) ? (
            <SkeletonBlock $height="260px" style={{ marginTop: 16 }} />
          ) : curatorsPending && history.isError ? (
            <EmptyNote>The curation history did not load.</EmptyNote>
          ) : curators.length === 0 ? (
            <EmptyNote>No curator activity in this range.</EmptyNote>
          ) : (
            <CuratorList>
              {curators.map((row, index) => (
                <CuratorRow key={row.address} to={`/address/${row.address}`}>
                  <AddressPicture address={row.address} />
                  <span style={{ minWidth: 0 }}>
                    <strong>
                      <VisuallyHidden>Number </VisuallyHidden>
                      <Rank>{index + 1}</Rank>
                      <VisuallyHidden>: </VisuallyHidden>
                      {truncateMiddle(row.address)}
                    </strong>
                    {/* Their activity against the top curator's, as
                          the one bar: requests, then challenges. */}
                    <CuratorBar>
                      <LaneBar
                        runs={[
                          {
                            key: 'requests',
                            weight: row.requests / curatorScale,
                            hue: 'var(--color-primary)',
                          },
                          {
                            key: 'challenges',
                            weight: row.challenges / curatorScale,
                            hue: 'var(--status-contested)',
                          },
                        ]}
                        extent={(row.requests + row.challenges) / curatorScale}
                        armed
                        delay={200 + index * 90}
                      />
                    </CuratorBar>
                    <Small $muted data-counts="" style={{ display: 'block' }}>
                      {plural(row.requests, 'request', 'requests')} ·{' '}
                      {plural(row.challenges, 'challenge', 'challenges')}
                    </Small>
                  </span>
                  <Won
                    title={`${plural(row.won, 'bounty', 'bounties')} won, all time`}
                    data-none={row.won === 0 ? '' : undefined}
                  >
                    {winsKnown ? formatInt(row.won) : '—'}
                    <VisuallyHidden>
                      {' '}
                      {row.won === 1 ? 'bounty' : 'bounties'} won, all time
                    </VisuallyHidden>
                  </Won>
                </CuratorRow>
              ))}
            </CuratorList>
          )}
        </CuratorsAside>
      </Featured>

      <ListsTable
        lists={scoped}
        open={openCounts}
        loading={loading}
        browseHref={browseHref}
        missing={figuresUnknown ? missingNames : undefined}
      />

      <LiveBoard
        open={board.open}
        openLists={board.openLists}
        live={board.live}
        rulings={rulings}
        figures={figures}
        prices={usdPrices}
        pricesSettled={pricesSettled}
        periods={data?.challengePeriods}
        checking={checkingWindows}
        now={now}
        unloaded={partialNames || undefined}
        stakeHref={stakeHref}
        rewards={rewards}
        reviewHref={reviewHref}
      />

      <SubmitChooser
        open={choosing}
        onClose={() => setChoosing(false)}
        lists={scoped}
        now={now}
      />
    </Page>
  )
}

export default Dashboard
