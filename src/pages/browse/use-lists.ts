import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  fetchDashboardData,
  fetchTestnetDashboardData,
  withTestnetLists,
} from 'pages/dashboard/data'
import {
  DASHBOARD_QUERY_KEY,
  dashboardRefreshIn,
  DASHBOARD_STALE_MS,
  TESTNET_DASHBOARD_QUERY_KEY,
} from 'pages/dashboard/query'
import { useSavedLoadsReady } from 'pages/dashboard/saved-load'
import {
  applyCreationTimes,
  fetchRegistryCreationTimes,
} from 'utils/registry-creation'
import {
  useVerifiedSets,
  withVerified,
} from 'components/curate/registry-shared-verified'
import { useNamedRegistries } from './metadata'
import { SUPPORTED_CHAIN_IDS, inScope } from './view'

/*
 * Every list Browse can show, from the dashboard's own load: read once and
 * shared, whichever of the two pages comes first. The Sepolia testnet is a
 * load of its own, read when the scope includes it or `testnet` asks.
 */
export const useLists = ({
  chains,
  testnetShown,
  testnetAsked,
}: {
  /** The chain filter ([] for all). */
  chains: number[]
  /** The scope shows the testnet: its load counts as the page's. */
  testnetShown: boolean
  /** The page wants to know whether the testnet has something. */
  testnetAsked: boolean
}) => {
  // A load saved by an earlier page load is looked up first (saved-load.ts).
  const savedReady = useSavedLoadsReady()
  const mainnets = useQuery({
    queryKey: DASHBOARD_QUERY_KEY,
    queryFn: fetchDashboardData,
    enabled: savedReady,
    staleTime: DASHBOARD_STALE_MS,
    refetchInterval: dashboardRefreshIn,
    // Back from another tab: refresh only a load older than the stale time.
    refetchOnWindowFocus: true,
  })
  const wantsTestnet = testnetShown || testnetAsked
  const testnet = useQuery({
    queryKey: TESTNET_DASHBOARD_QUERY_KEY,
    queryFn: fetchTestnetDashboardData,
    staleTime: DASHBOARD_STALE_MS,
    refetchInterval: dashboardRefreshIn,
    refetchOnWindowFocus: true,
    enabled: savedReady && wantsTestnet,
  })
  const data = useMemo(
    () =>
      mainnets.data && wantsTestnet && testnet.data
        ? withTestnetLists(mainnets.data, testnet.data)
        : mainnets.data,
    [mainnets.data, testnet.data, wantsTestnet],
  )

  // Real creation blocks (factory NewGTCR events): the shipped snapshot plus
  // the blocks since, read once per chain and shared with the dashboard
  // load's own read (utils/registry-creation.ts). The dashboard data already
  // carries what was known when it loaded.
  const creation = useQuery({
    queryKey: ['registryCreationTimes'],
    queryFn: () => fetchRegistryCreationTimes(SUPPORTED_CHAIN_IDS),
    staleTime: 10 * 60_000,
  })
  const dated = useMemo(
    () =>
      data
        ? creation.data
          ? applyCreationTimes(data.registries, creation.data)
          : data.registries
        : [],
    [data, creation.data],
  )
  // Lists the indexer knew only by their address get their real title
  // before filtering and sorting, so search and "Name A to Z" use the name
  // each row shows.
  const named = useNamedRegistries(dated)
  // Kleros Verified by the shared rule (the chain's Kleros list of lists
  // and the lists registered on it), read apart from the dashboard load: a
  // list whose chain has not answered is neither Verified nor Community yet.
  const verified = useVerifiedSets(SUPPORTED_CHAIN_IDS)
  const lists = useMemo(
    () => withVerified(named, verified.sets),
    [named, verified.sets],
  )

  // A chain in scope whose lists did not load: its lists and entries are
  // missing, so no count is given rather than a low one.
  const listsMissing = (data?.listFailedChains ?? []).filter((chainId) =>
    inScope(chains, chainId),
  )
  // A chain in scope whose list of lists did not answer: its lists are
  // neither Verified nor Community, so neither is counted.
  const standingMissing = verified.failed.filter((chainId) =>
    inScope(chains, chainId),
  )
  // The testnet's load only counts when the scope shows it.
  const failed = mainnets.isError || (testnetShown && testnet.isError)
  // The indexers' errors are swallowed and answered with empty lists, so an
  // answer without a single list means they did not answer (every supported
  // chain has lists, its list of lists at least).
  const unanswered = !!data && data.registries.length === 0

  return {
    lists,
    activities: data?.activities,
    mainnetsLoaded: !!mainnets.data,
    generatedAt: data?.generatedAt,
    unanswered,
    loading:
      mainnets.isLoading ||
      (testnetShown && testnet.isLoading) ||
      (!data && !failed) ||
      verified.pending,
    failed,
    refreshing: mainnets.isFetching || (wantsTestnet && testnet.isFetching),
    listsMissing,
    standingMissing,
    /** Asks again for what did not answer. */
    retry: () => {
      if (failed || unanswered || listsMissing.length > 0) {
        void mainnets.refetch()
        if (wantsTestnet) void testnet.refetch()
      }
      verified.retry()
    },
  }
}
