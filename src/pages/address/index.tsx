import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import styled from 'styled-components'
import { useParams, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAccount } from 'wagmi'
import { getAddress, isAddress } from 'viem'
import useDocumentHead from 'hooks/use-document-head'
import useNow from 'hooks/use-now'
import { useMediaQuery } from 'pages/guide/hooks'
import { NETWORKS } from 'config/networks'
import { useRelatedEntries } from 'hooks/use-entry-checks'
import {
  Button,
  EmptyState,
  Page,
  SkeletonBlock,
  Surface,
  VisuallyHidden,
  truncateMiddle,
} from 'components/curate/primitives'
import type { ListView } from 'components/curate/list-views'
import { scrollToToolbar, TOOLBAR_NARROW } from 'components/curate/toolbar'
import { ViewTabs } from 'components/curate/view-tabs'
import {
  readVerifiedSets,
  withVerified,
} from 'components/curate/registry-shared-verified'
import ErrorPage from 'pages/error-page'
import {
  ZERO_ADDRESS,
  fetchDashboardData,
  fetchTestnetDashboardData,
  normalizeAddress,
} from 'pages/dashboard/data'
import {
  DASHBOARD_QUERY_KEY,
  DASHBOARD_STALE_MS,
  TESTNET_DASHBOARD_QUERY_KEY,
} from 'pages/dashboard/query'
import { seedSavedLoads } from 'pages/dashboard/saved-load'
import { parseRange, type ChartRange } from 'pages/dashboard/view'
import { listKey, useListPeriods } from 'pages/review/data'
import { formatAgo } from 'utils/time'
import {
  PERMANENT_PROFILE_LIMIT,
  PROFILE_LIMIT,
  SUPPORTED_CHAIN_IDS,
  buildBadges,
  chainName,
  emptyStats,
  entryKey,
  fetchAddressProfileData,
  fetchGovernedRegistries,
  readEntryLines,
  searchHistory,
  type AddressStats,
  type GovernedRegistry,
  type ProfileActivity,
  type RegistryIndex,
} from './data'
import { GovernancePanel } from './governance'
import { fetchCurateJury } from './jury'
import {
  ACTION_KINDS,
  PAGE_SIZE,
  PHONE_PAGE_SIZE,
  activeChains,
  chainNames,
  eitherChain,
  coverage,
  formatInt,
  hasStatus,
  inScope,
  isKind,
  jurorBadge,
  listKeyOf,
  listOptions,
  listsNamed,
  openingRange,
  openingScope,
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
  type ActionKind,
  type ActionResult,
  type ProfileView,
} from './view'
import { ActivityChart } from './chart'
import { ActivitySection } from './activity'
import { ProfileHead } from './head'
import { LISTED_LIMIT, ListedAs } from './listed'
import { RecordStrip } from './record'

/*
 * An address (/address/:address). First what the lists say about it, when any
 * entry names it (listed.tsx): that is what a contract's page is. Then, for
 * whoever has acted, the curator's profile: who the address is, its record
 * (what it asked for, what came of it, the badges that earned), when it was
 * active, and then every action it took, or the lists it governs. Every
 * figure is counted from the actions the page read, so a figure, the tab
 * that repeats it and the rows under the tab never disagree.
 *
 * All of it describes one scope, the main networks or one chain, and what
 * the reader chose (the view, the filters, the search, the page, the chart's
 * range) is in the address, so a link opens the same thing.
 *
 * The governance scan (one governor() read per indexed list) and the juror
 * record (court index and chain) are queries of their own: the figures, the
 * chart and the list never wait for them.
 */

const Panel = styled(Surface)`
  overflow: hidden;
`

const Listed = styled.div`
  margin-bottom: 24px;
`

const Views = styled.div`
  margin-top: 28px;

  @media (max-width: 720px) {
    margin-top: 20px;
  }
`

const TabsWaiting = styled.div`
  display: flex;
  align-items: center;
  gap: 26px;
  height: 44px;
  box-shadow: inset 0 -1px 0 var(--glass-border);
`

const Quiet = styled.p`
  margin: 0;
  color: var(--color-muted);
  font-size: var(--fs-body);
  line-height: var(--lh-body);
`

/* What the figures leave out, right under them. */
const Notes = styled.div`
  margin-top: 10px;
  color: var(--color-muted);
  font-size: var(--fs-small);
  line-height: var(--lh-small);

  > p {
    margin: 0;
  }

  > p + p {
    margin-top: 4px;
  }
`

const TAB_LABELS: Record<ProfileView, string> = {
  all: 'All actions',
  submission: 'Submissions',
  removal: 'Removals',
  challenge: 'Challenges',
  governed: 'Governed lists',
}

/** How long a profile's read (and its governance scan) counts as fresh. */
const PROFILE_REFRESH_MS = 5 * 60_000

/** How long the registry index stays cached for an open profile. */
const INDEX_GC_MS = 30 * 60_000

/** A value once it has stopped changing: a search is asked for, not each letter. */
const useSettled = <T,>(value: T, ms: number): T => {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(value), ms)
    return () => window.clearTimeout(timer)
  }, [value, ms])
  return settled
}

const AddressPage = () => {
  const params = useParams()
  const [searchParams, setSearchParams] = useSearchParams()
  const address = normalizeAddress(params.address)
  const validAddress = isAddress(address)
  const isZero = address === ZERO_ADDRESS
  const now = useNow(30_000)
  const { address: connectedAddress, isConnected } = useAccount()
  const isYou =
    validAddress &&
    isConnected &&
    normalizeAddress(connectedAddress) === address

  /* ---------- What is read ---------- */

  // The registry index comes from the dashboard's own queries (the mainnets
  // and the testnet, every chain a profile covers), so the profile, the
  // governance scan and the dashboard and browse pages share their loads and
  // cache: a load already in the cache is reused as it is (titles, logos and
  // the lists to scan barely change), so a profile's own refresh never
  // re-runs a whole dashboard load. Kleros Verified is stamped by the shared
  // rule (the registry pages' and Browse's cached sets), never taken from the
  // index.
  const queryClient = useQueryClient()
  const readIndex = useCallback(async (): Promise<RegistryIndex> => {
    // Loads saved by an earlier page load come first (saved-load.ts).
    await seedSavedLoads(queryClient)
    const [mainnets, testnet, sets] = await Promise.all([
      // Nothing on this page observes these keys, so the default five-minute
      // gcTime would drop them just before each refresh and re-run both
      // whole loads: keep them for the life of an open profile.
      queryClient.ensureQueryData({
        queryKey: DASHBOARD_QUERY_KEY,
        queryFn: fetchDashboardData,
        staleTime: DASHBOARD_STALE_MS,
        gcTime: INDEX_GC_MS,
        // A load saved by an earlier visit may be hours old: use it now and
        // refresh it behind the page.
        revalidateIfStale: true,
      }),
      queryClient.ensureQueryData({
        queryKey: TESTNET_DASHBOARD_QUERY_KEY,
        queryFn: fetchTestnetDashboardData,
        staleTime: DASHBOARD_STALE_MS,
        gcTime: INDEX_GC_MS,
        revalidateIfStale: true,
      }),
      readVerifiedSets(SUPPORTED_CHAIN_IDS, queryClient),
    ])
    return {
      registries: withVerified(
        [...mainnets.registries, ...testnet.registries],
        sets,
      ),
      missingChains: [
        ...(mainnets.listFailedChains ?? []),
        ...(testnet.listFailedChains ?? []),
      ],
    }
  }, [queryClient])

  const query = useQuery({
    queryKey: ['addressProfile', address],
    queryFn: () => fetchAddressProfileData(address, readIndex),
    enabled: validAddress,
    // Read when the profile opens and after the reader's own transactions
    // (they invalidate this key); not on a timer: each refresh walks every
    // request of the address on a shared request limit, for a page nobody
    // watches live.
    staleTime: PROFILE_REFRESH_MS,
  })
  const data = query.data
  // isPending is false once the query errors, so the error state can render.
  const loading = validAddress && query.isPending

  // Under the profile's key, so a governor update that invalidates
  // ['addressProfile'] or ['addressProfile', address] refreshes it too.
  const governedQuery = useQuery({
    queryKey: ['addressProfile', address, 'governed'],
    queryFn: () => fetchGovernedRegistries(address, readIndex),
    enabled: validAddress,
    staleTime: PROFILE_REFRESH_MS,
  })
  const governedAll: GovernedRegistry[] | undefined =
    governedQuery.data?.registries
  const governedPending = validAddress && governedQuery.isPending

  // Under the profile's key too. Draws trail the chain by minutes and a
  // juror's record changes slowly, so it is read when the profile opens.
  const juryQuery = useQuery({
    queryKey: ['addressProfile', address, 'jury'],
    queryFn: () => fetchCurateJury(address),
    enabled: validAddress && !isZero,
    staleTime: 10 * 60_000,
  })
  // The zero address has no jury read (the query is disabled).
  const juryPending = validAddress && !isZero && juryQuery.isPending

  // What the lists say about the address: every entry that names it.
  const listedQuery = useRelatedEntries(
    validAddress && !isZero ? address : undefined,
    NETWORKS.gnosis,
    undefined,
    LISTED_LIMIT,
  )
  const listed = listedQuery.data
  const indexQuery = useQuery({
    queryKey: ['addressProfile', 'lists'],
    queryFn: async () => (await readIndex()).registries,
    enabled: !!listed,
    staleTime: DASHBOARD_STALE_MS,
  })

  /* ---------- The scope ---------- */

  // The profile's per-chain figures with the governed lists added once the
  // scan settles, so a chain the address only governs on gets its place.
  const breakdown = useMemo(() => {
    if (!data) return undefined
    const merged: Record<number, AddressStats> = {}
    for (const [chainId, chainStats] of Object.entries(data.chainBreakdown))
      merged[Number(chainId)] = { ...chainStats }
    for (const registry of governedAll ?? []) {
      if (!merged[registry.chainId]) merged[registry.chainId] = emptyStats()
      merged[registry.chainId].governedLists += 1
    }
    return merged
  }, [data, governedAll])
  const chains = useMemo(() => activeChains(breakdown), [breakdown])
  const scope = parseScope(searchParams.get('chain')) ?? openingScope(chains)
  const governed = useMemo(
    () =>
      (governedAll ?? []).filter((registry) =>
        inScope(scope, registry.chainId),
      ),
    [governedAll, scope],
  )
  const activities = useMemo(
    () =>
      (data?.activities ?? []).filter((activity) =>
        inScope(scope, activity.chainId),
      ),
    [data, scope],
  )
  const records = useMemo(
    () => ACTION_KINDS.map((kind) => recordOf(activities, kind)),
    [activities],
  )
  const covered = useMemo(() => coverage(activities), [activities])
  const badges = data
    ? scope === 'all'
      ? data.badges
      : buildBadges(breakdown?.[scope] ?? emptyStats())
    : undefined
  const juror = jurorBadge(juryQuery.data, scope, juryPending)

  // Chains in the scope whose indexer did not answer: their actions are
  // missing, so the figures are lower bounds, and with nothing read the
  // profile is unknown rather than quiet.
  const capped = (data?.cappedChains ?? []).filter((id) => inScope(scope, id))
  const failed = (data?.failedChains ?? []).filter((id) => inScope(scope, id))
  const lower = capped.length > 0 || failed.length > 0
  const unread = !loading && failed.length > 0 && activities.length === 0
  // A refresh that fails keeps the last data (React Query keeps it on a
  // failed refetch): the sections stay, an open governance dialog included,
  // and a note says the data is older. Only no data at all is an error.
  const broken = (query.isError && !data) || unread
  const quiet = !loading && !broken && activities.length === 0
  // Until the jury read lands, a quiet profile does not know what it leads
  // with: it keeps its loading strip, so it never shows one line first and
  // then grows a row of figures above it.
  const settling = quiet && juror.state === 'loading'
  const jurorOnly = quiet && juror.state === 'ready' && juror.seats > 0
  const governedPartial = (governedQuery.data?.unreadChains ?? []).some((id) =>
    inScope(scope, id),
  )
  const governedUnknown =
    (governedQuery.isError && !governedAll) ||
    (governedPartial && governed.length === 0)

  // What the address is on Curate across every chain, whatever the scope. Who
  // has acted is a curator whatever the other two reads say, so that is told
  // at once and they only add to it; anybody else waits for both, so nobody
  // is first called one thing and then another.
  const acted = (data?.stats.activity ?? 0) > 0
  const roles =
    loading || (!acted && (governedPending || juryPending))
      ? undefined
      : profileRoles({
          acted,
          governs: (governedAll?.length ?? 0) > 0,
          judges: SUPPORTED_CHAIN_IDS.some(
            (id) => (juryQuery.data?.chains[id]?.seats ?? 0) > 0,
          ),
        })
  // "Not on Curate yet" is said only once every read answered in full.
  const everyReadAnswered =
    data?.failedChains.length === 0 &&
    governedQuery.data?.unreadChains.length === 0 &&
    (isZero || juryQuery.data?.unreadChains.length === 0)
  // An invalid address renders the error page, which names itself.
  useDocumentHead(
    validAddress
      ? `${roles && roles.length > 0 ? `${roles.join(' · ')} ` : ''}${truncateMiddle(address)} | Kleros Curate`
      : undefined,
    validAddress
      ? `Submissions, removals, challenges and governed lists of ${address} across Kleros Curate lists.`
      : undefined,
  )

  /* ---------- What the reader chose ---------- */

  const setParams = (changes: Record<string, string | undefined>) => {
    const next = new URLSearchParams(searchParams)
    // Another filter starts again from the first page; the chart's range is
    // not the list's.
    if (!('page' in changes) && !('range' in changes)) next.delete('page')
    for (const [key, value] of Object.entries(changes))
      if (value) next.set(key, value)
      else next.delete(key)
    setSearchParams(next, { replace: true, preventScrollReset: true })
  }

  const range = parseRange(
    searchParams.get('range'),
    useMemo(() => openingRange(activities, now), [activities, now]),
  )
  const buckets = useMemo(
    () => rangeBuckets(activities, range, now),
    [activities, range, now],
  )

  // Only the views the address has: a kind it never took is no tab, and with
  // a single kind that kind is every action.
  const views = useMemo(() => {
    const taken = records.filter((record) => record.total > 0)
    const tabs: ListView[] = taken.map(({ kind, total }) => ({
      key: kind,
      label: TAB_LABELS[kind],
      filters: [],
      count: total,
      capped: lower,
    }))
    if (taken.length > 1)
      tabs.unshift({
        key: 'all',
        label: TAB_LABELS.all,
        filters: [],
        count: activities.length,
        capped: lower,
      })
    if (governed.length > 0)
      tabs.push({
        key: 'governed',
        label: TAB_LABELS.governed,
        filters: [],
        count: governed.length,
        capped: governedPartial,
      })
    return tabs
  }, [records, activities.length, lower, governed.length, governedPartial])
  const asked = parseView(searchParams)
  const view = (views.find((tab) => tab.key === asked) ?? views[0])?.key as
    | ProfileView
    | undefined
  const actions: 'all' | ActionKind =
    view === undefined || view === 'governed' ? 'all' : view

  const status = parseStatus(searchParams)
  const list = searchParams.get('list') ?? 'all'
  const search = searchParams.get('q') ?? ''
  const phone = useMediaQuery(TOOLBAR_NARROW)
  const pageSize = phone ? PHONE_PAGE_SIZE : PAGE_SIZE

  /** The page's query string with another view or filter on, from page 1. */
  const searchWith = (changes: Record<string, string | undefined>) => {
    const next = new URLSearchParams(searchParams)
    for (const key of ['tab', 'show', 'status', 'list', 'q', 'page'])
      next.delete(key)
    for (const [key, value] of Object.entries(changes))
      if (value) next.set(key, value)
    return next.size > 0 ? `?${next.toString()}` : ''
  }
  const searchOfView = (tab: ListView) =>
    tab.key === 'governed'
      ? searchWith({ tab: 'governed' })
      : searchWith({ show: tab.key === 'all' ? undefined : tab.key })
  const searchOfPart = (kind: ActionKind, result: ActionResult) =>
    searchWith({ show: kind, status: result })

  /* ---------- The search ---------- */

  const everyList = useMemo(() => listOptions(activities), [activities])
  const term = useSettled(search.trim(), 300)
  // The names not read yet are the indexer's to search. A profile of a few
  // pages has them all, and asks nothing.
  const unnamed = useMemo(
    () =>
      activities.some(
        (activity) => activity.registryKind === 'standard' && !activity.entry,
      ),
    [activities],
  )
  const asks = unnamed && term !== ''
  const searchQuery = useQuery({
    queryKey: ['addressProfile', address, 'search', scope, term.toLowerCase()],
    queryFn: () =>
      searchHistory(
        address,
        searchTerms(term),
        scopeChains(scope).filter((id) =>
          activities.some((activity) => activity.chainId === id),
        ),
        (word, id) => listsNamed(everyList, word, id),
      ),
    enabled: asks,
    staleTime: PROFILE_REFRESH_MS,
  })
  const searching =
    unnamed &&
    search.trim() !== '' &&
    (term !== search.trim() || searchQuery.isFetching)

  /* ---------- The rows ---------- */

  const inView = useMemo(
    () => activities.filter((activity) => isKind(activity, actions)),
    [activities, actions],
  )
  const onList = useMemo(
    () =>
      list === 'all'
        ? inView
        : inView.filter((activity) => listKeyOf(activity) === list),
    [inView, list],
  )
  const statuses = useMemo(
    () => statusOptions(onList, actions),
    [onList, actions],
  )
  const withStatus = useMemo(
    () => inView.filter((activity) => hasStatus(activity, status, actions)),
    [inView, status, actions],
  )
  const lists = useMemo(() => listOptions(withStatus), [withStatus])
  const shown = useMemo(
    () =>
      searchActivities(
        onList.filter((activity) => hasStatus(activity, status, actions)),
        address,
        search,
        asks ? searchQuery.data?.ids : undefined,
      ),
    [onList, status, actions, address, search, asks, searchQuery.data],
  )
  const pageCount = Math.max(1, Math.ceil(shown.length / pageSize))
  const page = Math.min(parsePage(searchParams.get('page')), pageCount)
  const visible = shown.slice((page - 1) * pageSize, page * pageSize)

  // The first pages' entries came with the profile; the others are named as
  // their page is opened, once.
  const toName = visible.filter(
    (activity) => activity.itemID && !activity.entry,
  )
  const linesQuery = useQuery({
    queryKey: ['entryLines', toName.map(entryKey).join(',')],
    queryFn: async () => readEntryLines(toName, (await readIndex()).registries),
    enabled: toName.length > 0,
    staleTime: Infinity,
  })

  // When each open request closes: its list's challenge period, read on chain.
  const openLists = useMemo(() => {
    const open = new Map<
      string,
      { key: string; chainId: number; registry: string }
    >()
    for (const activity of data?.activities ?? []) {
      if (activity.registryKind !== 'standard') continue
      if (resultOf(activity) !== 'open') continue
      const key = listKey(activity.chainId, activity.registryAddress)
      open.set(key, {
        key,
        chainId: activity.chainId,
        registry: activity.registryAddress,
      })
    }
    return [...open.values()]
  }, [data])
  const periods = useListPeriods(openLists).data
  const closesOf = (activity: ProfileActivity) => {
    const period = periods?.get(
      listKey(activity.chainId, activity.registryAddress),
    )
    return period !== undefined && activity.requestedAt
      ? activity.requestedAt + period
      : undefined
  }

  /* ---------- Moving about ---------- */

  const tabsRef = useRef<HTMLDivElement>(null)
  const toolbarRef = useRef<HTMLDivElement>(null)
  // A count in the record opens the actions behind it, further down: they
  // come into view, unless they already are.
  const showList = () => {
    const node = tabsRef.current
    if (!node || node.getBoundingClientRect().top < window.innerHeight * 0.6)
      return
    const still = window.matchMedia?.(
      '(prefers-reduced-motion: reduce)',
    ).matches
    node.scrollIntoView({
      block: 'start',
      behavior: still ? 'auto' : 'smooth',
    })
  }

  if (!validAddress)
    return (
      <ErrorPage
        code="400"
        title="Not an address"
        message="A profile is /address/ followed by a 0x address of 40 hex characters."
      />
    )

  const failedOn = chainNames(failed)
  const retry = () => {
    void query.refetch()
    if (governedQuery.isError || governedPartial) void governedQuery.refetch()
  }
  const stale = query.isError && data
  const governedStale = governedQuery.isError && governedAll
  const ago = (ms: number) => formatAgo(Math.floor(ms / 1000), now)
  const notes = [
    stale &&
      `This could not be refreshed. It is as of ${ago(data.generatedAt)}.`,
    failed.length > 0 &&
      activities.length > 0 &&
      `The indexer did not answer for ${failedOn}, so its actions are missing and the figures are at least what they say.`,
    capped.length > 0 &&
      `On ${chainNames(capped)} the read stopped before the oldest requests (it takes ${formatInt(PROFILE_LIMIT)} on a Standard list’s chain and ${formatInt(PERMANENT_PROFILE_LIMIT)} on Stake lists), so the figures are at least what they say.`,
    governedStale &&
      `The governed lists could not be refreshed. They are as of ${ago(governedQuery.dataUpdatedAt)}.`,
    !broken &&
      governedUnknown &&
      'Whether it governs a list could not be read. Try again later.',
    governedPartial &&
      governed.length > 0 &&
      'Some lists’ governors could not be read, so it may govern more than these.',
  ].filter((note): note is string => Boolean(note))

  const tabs = view !== undefined
  const showActions = !broken && (loading || (tabs && !quiet))

  return (
    <Page>
      <ProfileHead
        address={address}
        isYou={isYou}
        isZero={isZero}
        loading={loading}
        roles={roles}
        rolesKnown={
          everyReadAnswered && !listedQuery.isLoading && !listedQuery.isError
        }
        listed={!!listed?.length}
        first={covered?.oldest}
        last={covered?.newest}
        firstKnown={!lower}
        chains={chains}
        scope={scope}
        onScope={(value) =>
          setParams({
            chain: value === 'all' ? undefined : value,
            list: undefined,
            status: undefined,
            show: undefined,
          })
        }
        now={now}
      />

      {listed && (listed.length > 0 || (quiet && !settling && !jurorOnly)) && (
        <Listed>
          <ListedAs
            address={getAddress(address)}
            entries={listed}
            lists={indexQuery.data ?? []}
            featured={quiet && !jurorOnly}
            now={now}
          />
        </Listed>
      )}
      {broken ? (
        <Surface $padding="none">
          <EmptyState
            icon="activity"
            titleAs="h2"
            title="This profile could not be loaded"
            action={
              <Button
                type="button"
                $variant="secondary"
                $size="sm"
                onClick={retry}
              >
                Try again
              </Button>
            }
          >
            {failed.length > 0
              ? `The indexer did not answer for ${failedOn}, so what this address did there is not known.`
              : 'The indexers did not answer.'}
          </EmptyState>
        </Surface>
      ) : quiet && !settling && !jurorOnly ? (
        // A listed contract has no record of its own to speak of.
        !!listed?.length && !isZero ? null : (
          <Quiet role="status">
            {isZero
              ? 'It is the empty placeholder on chain, so it never submits or challenges anything.'
              : `It has not submitted, removed or challenged an entry on ${
                  scope === 'all'
                    ? eitherChain(scopeChains('all'))
                    : chainName(scope)
                }.`}
          </Quiet>
        )
      ) : (
        <Panel $featured $padding="none">
          <VisuallyHidden as="h2">Record</VisuallyHidden>
          <RecordStrip
            loading={loading || settling}
            records={records}
            lower={lower}
            badges={badges}
            juror={juror}
            hrefOf={searchOfPart}
            onOpen={showList}
          />
          {(loading || buckets) && (
            <ActivityChart
              buckets={buckets}
              range={range}
              onRange={(value: ChartRange) => setParams({ range: value })}
            />
          )}
        </Panel>
      )}
      {notes.length > 0 && (
        <Notes role="status">
          {notes.map((note) => (
            <p key={note}>{note}</p>
          ))}
        </Notes>
      )}

      {(showActions || tabs) && (
        <Views ref={tabsRef}>
          <VisuallyHidden as="h2">
            {view === 'governed' ? 'Governed lists' : 'Activity'}
          </VisuallyHidden>
          {loading ? (
            <TabsWaiting aria-hidden>
              <SkeletonBlock $width="96px" $height="14px" />
              <SkeletonBlock $width="112px" $height="14px" />
              <SkeletonBlock $width="88px" $height="14px" />
            </TabsWaiting>
          ) : (
            <ViewTabs
              label="Activity"
              views={views}
              current={view ?? ''}
              searchOf={searchOfView}
            />
          )}
        </Views>
      )}

      {showActions && view !== 'governed' && (
        <ActivitySection
          address={address}
          loading={loading}
          rows={visible}
          lines={linesQuery.data}
          naming={linesQuery.isFetching}
          closesOf={closesOf}
          view={actions}
          manyChains={
            new Set(activities.map((activity) => activity.chainId)).size > 1
          }
          now={now}
          query={search}
          onQuery={(value) => setParams({ q: value })}
          searching={searching}
          searchPartial={asks && (searchQuery.data?.failed.length ?? 0) > 0}
          status={status}
          statuses={statuses}
          onStatus={(value) =>
            setParams({
              status: value === 'any' ? undefined : value,
              // What ?show=disputed links to is a status now.
              ...(searchParams.get('show') === 'disputed' && {
                show: undefined,
              }),
            })
          }
          list={list}
          lists={lists}
          onList={(key) => setParams({ list: key === 'all' ? undefined : key })}
          onReset={() =>
            setParams(
              search
                ? { q: undefined }
                : { status: undefined, list: undefined },
            )
          }
          found={shown.length}
          foundCapped={asks && (searchQuery.data?.capped.length ?? 0) > 0}
          page={page}
          pageSize={pageSize}
          onPage={(next) => {
            setParams({ page: next > 1 ? String(next) : undefined })
            scrollToToolbar(toolbarRef.current)
          }}
          toolbarRef={toolbarRef}
        />
      )}

      {/* Kept while another tab is open, so a governance save written into
          the rows survives a look at the activity. */}
      {governed.length > 0 && (
        <div hidden={view !== 'governed'}>
          <GovernancePanel
            registries={governed}
            profileAddress={address}
            isZero={isZero}
          />
        </div>
      )}
    </Page>
  )
}

export default AddressPage
