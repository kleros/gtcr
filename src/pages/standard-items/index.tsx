import React, {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { succeededListOfLists } from 'config/list-of-lists'
import styled from 'styled-components'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ItemTypes } from '@kleros/gtcr-encoder'
import { BigNumber, utils as ethersUtils } from 'ethers'
import localforage from 'localforage'
import { STALE_TIME } from 'consts'
import useUrlChainId from 'hooks/use-url-chain-id'
import useNow from 'hooks/use-now'
import useDocumentHead from 'hooks/use-document-head'
import useNativeCurrency from 'hooks/native-currency'
import useCourtName from 'hooks/use-court-name'
import { useAttachment } from 'hooks/use-attachment'
import { WalletContext } from 'contexts/wallet-context'
import { StandardTCRViewContext } from 'contexts/standard-tcr-view-context'
import { useGraphqlBatcher } from 'contexts/graphql-batcher'
import { wonOfDecided } from 'utils/percent'
import { STANDARD_ITEMS_QUERY } from 'utils/graphql'
import { STANDARD_DISPUTED_BEFORE_QUERY } from 'utils/graphql/standard-items'
import {
  FILTER_KEYS,
  searchStrToFilterObjStandard,
  updateStandardFilter,
} from 'utils/filters'
import { STATUS_CODE } from 'utils/item-status'
import { parseIpfs, storedFileUrl } from 'utils/ipfs-parse'
import { sanitizeItemFile } from 'utils/item-file-guard'
import { formatDurationLong } from 'utils/time'
import { getAddressPage } from 'utils/network-utils'
import { asSentence, capitalizeFirstLetter } from 'utils/string'
import { unnamedTitle } from 'utils/page-title'
import { truncateAtWord } from 'utils/truncate-at-word'
import { klerosAddresses } from 'config/tcr-addresses'
import useSeerMarketsData from 'components/custom-registries/seer/use-seer-markets-data'
import { isSeerRegistry } from 'components/custom-registries/seer/is-seer-registry'
import ETHAmount from 'components/eth-amount'
import { Pagination } from 'components/ui'
import type { V2Field } from 'components/curate/v2'
import {
  Button,
  Page,
  Small,
  truncateMiddle,
} from 'components/curate/primitives'
import { CurateIcon } from 'components/curate/icons'
import { CuratorAddress } from 'components/curate/chrome-address'
import { ListGovernance } from 'components/curate/list-governance'
import { standardExportScope } from 'components/curate/registry-export'
import { useRegistryExport } from 'components/curate/use-registry-export'
import {
  courtPhrase,
  RegistryHeader,
  type RegistryFact,
  type RegistryParameter,
} from 'components/curate/registry-header'
import { RegistryToolbar } from 'components/curate/registry-toolbar'
import { scrollToToolbar } from 'components/curate/toolbar'
import { ViewTabs } from 'components/curate/view-tabs'
import {
  viewOf,
  withFilters,
  type ListView,
} from 'components/curate/list-views'
import {
  listHasNetworks,
  networksFrom,
  withNetworkToggled,
} from 'components/curate/registry-shared-network'
import {
  EntryList,
  tableColumns,
  type EntryRow,
} from 'components/curate/entry-list'
import { standardEntryStatus } from 'components/curate/entry-status'
import type { ExplainerStep } from 'components/curate/explainer'
import {
  RegistryEmpty,
  RegistryListSkeleton,
} from 'components/curate/registry-standard-states'
import {
  CHALLENGE_CAP,
  useStandardSummary,
} from 'components/curate/registry-standard-summary'
import { useRegistryLayout } from 'components/curate/registry-shared-layout'
import { useRegistryVerified } from 'components/curate/registry-shared-verified'
import {
  LIST_OF_LISTS_ADDRESS_LABEL,
  listOfListsEntryAddress,
} from 'components/curate/verified-rule'
import {
  readActionLink,
  submitPathFor,
} from 'components/curate/registry-shared-action-link'
import {
  listSearchFrom,
  withListSearch,
} from 'components/curate/registry-shared-search'
import { MAINNET_CHAIN_IDS } from 'pages/dashboard/view'
import ErrorPage from '../error-page'
import {
  readIndexedItem,
  settledAt,
  type IndexedItem,
  type IndexedRequest,
} from './indexed-item'
import { openNote } from './open-note'
import {
  ITEMS_PER_PAGE,
  SEARCH_LIMIT,
  SEARCH_MIN,
  pageFrom,
  standardItemsVariables,
  standardItemsWhere,
} from './query'
import {
  LIST_FILE_FAILED,
  LIST_LOAD_FAILED,
  LIST_SETTINGS_FAILED,
} from '../error-page/copy'

/*
 * A Standard list's page (/tcr/:chainId/:tcrAddress): what the list is and
 * the one action with its exact deposit, then its entries by what can be
 * done about them (the tabs, each with its count), what narrows and orders
 * them, and the entries in the remembered layout, each with its status and
 * the time left. Everything that chooses entries is in the URL. A page or
 * filter change keeps the current rows (dimmed) until the next ones land, so
 * nothing flashes.
 */

export const NSFW_FILTER_KEY = 'NSFW_FILTER_KEY'
/**
 * The "Previously disputed" count reads at most this many ids; a read that
 * fills it is a lower bound ("1,000+") and the pages run on past it.
 */
const DISPUTED_BEFORE_LIMIT = 1000

/** Every entry the registry counters know of. */
const counterTotal = (counters: RegistryCounters) =>
  Number(counters.numberOfAbsent) +
  Number(counters.numberOfRegistered) +
  Number(counters.numberOfRegistrationRequested) +
  Number(counters.numberOfClearingRequested) +
  Number(counters.numberOfChallengedRegistrations) +
  Number(counters.numberOfChallengedClearing)

/** Statuses hidden behind a reveal while the sensitive-content filter is on. */
const HIDDEN_STATUS_CODES = new Set<number>([
  STATUS_CODE.REJECTED,
  STATUS_CODE.REMOVED,
  STATUS_CODE.CHALLENGED,
  STATUS_CODE.CROWDFUNDING,
  STATUS_CODE.CROWDFUNDING_WINNER,
])

interface RegistryCounters {
  numberOfAbsent: string
  numberOfRegistered: string
  numberOfRegistrationRequested: string
  numberOfClearingRequested: string
  numberOfChallengedRegistrations: string
  numberOfChallengedClearing: string
}

interface StandardItemsResult {
  lregistry?: RegistryCounters | null
  litems?: IndexedItem[]
}

interface SeerMarket {
  marketName?: string
  outcomes?: string[]
}

/*
 * Seer registries: each entry is a Seer market (its "Market" column is the
 * market's address). The list adds the market's name, its outcomes and a
 * link to the market on Seer, with the details block's URL. The added
 * columns are named apart from the registry's own, since cells are matched
 * to columns by label.
 */
/** A badges list's note, where other lists have their submit button. */
const BADGES_RETIRED =
  'Badges are retired: this badges list takes no new entries in Curate.'

/** In place of the fields of an entry whose file is missing or unreadable. */
const ENTRY_UNREAD = 'This entry’s file could not be read.'

const SEER_MARKET_LABEL = 'Market name'
const SEER_OUTCOMES_LABEL = 'Outcomes'

const seerMarketUrl = (chainId: number, marketAddress: string) =>
  `https://app.seer.pm/markets/${chainId}/${marketAddress}`

/** A subgraph item with its decoded fields, as the list renders it. */
interface RegistryItem {
  tcrData: SubgraphItem & { mergedData?: V2Field[] }
  columns: V2Field[]
  errors: string[]
  seerMarketData?: SeerMarket
  /** The address its Seer market was found by, for the link to Seer. */
  seerMarketAddress?: string
}

const integer = new Intl.NumberFormat('en-US')

/** "51.6 xDAI" from a wei amount, for hints and sentences. */
const formatAmount = (
  amount: BigNumber | undefined,
  symbol: string,
): string | undefined =>
  amount
    ? `${ethersUtils.formatEther(amount).replace(/\.?0+$/, '')} ${symbol}`
    : undefined

/**
 * ERC-792 extra data as Kleros encodes it: the court id in the first 32
 * bytes, the number of jurors in the next 32. Only meaningful when the
 * list's arbitrator is the chain's Kleros arbitrator; other arbitrators may
 * lay their extra data out differently, so callers check that first.
 */
const decodeCourt = (
  extraData: string | undefined,
): { courtId: string; jurors: string } | undefined => {
  if (!extraData || !extraData.startsWith('0x')) return undefined
  const hex = extraData.slice(2)
  if (!/^[0-9a-fA-F]{128,}$/.test(hex)) return undefined
  return {
    courtId: BigNumber.from(`0x${hex.slice(0, 64)}`).toString(),
    jurors: BigNumber.from(`0x${hex.slice(64, 128)}`).toString(),
  }
}

/** "Tag" reads as "tag" in a sentence; acronyms such as "NFT" stay as they are. */
const sentenceCase = (name: string): string =>
  name.length > 1 && name[1] === name[1].toLowerCase()
    ? name[0].toLowerCase() + name.slice(1)
    : name

const valueText = (value: unknown): string => {
  if (value === null || value === undefined) return ''
  if (typeof value === 'string' || typeof value === 'number')
    return String(value)
  if (Array.isArray(value)) return value.map(valueText).join(' ')
  if (typeof value === 'object')
    return Object.values(value as Record<string, unknown>)
      .map(valueText)
      .join(' ')
  return ''
}

/** Matches the search box against the item id, its status and its values. */
const itemMatchesSearch = (item: RegistryItem, rawSearch: string): boolean => {
  const query = rawSearch.trim().toLowerCase()
  if (!query) return true
  const text = [
    item.tcrData.itemID,
    item.tcrData.ID,
    item.tcrData.status,
    item.columns.map((column) => column.value),
    item.tcrData.mergedData?.map((field) => field.value),
  ]
    .map(valueText)
    .join(' ')
    .toLowerCase()
  return text.includes(query)
}

/* A contract's explorer link (the arbitrator): a 24px target, and it says
   it opens a new tab. */
const AddressLink = styled.a`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 24px;
  color: var(--color-primary);
  text-decoration: none;

  svg {
    flex: 0 0 auto;
    opacity: 0.8;
  }

  &:hover {
    text-decoration: underline;
  }
`

const SrOnly = styled.span`
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
`

/* While the next page or filter loads, the current rows stay and dim. */
const Entries = styled.section`
  margin-top: 0;

  > :first-child {
    transition: opacity var(--dur-hover, 180ms) var(--ease-out, ease-out);
  }

  &[data-refreshing='true'] > :first-child {
    opacity: 0.55;
  }
`

const Views = styled.div`
  margin-top: 18px;
`

/* What the open requests are worth, under what narrows them. */
const Stakes = styled.p`
  margin: -2px 0 14px;
  color: var(--color-muted);
  font-size: var(--fs-small);
  line-height: var(--lh-small);
  text-wrap: pretty;
`

const Footer = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px 16px;
  margin-top: 16px;
`

const Items = () => {
  const navigate = useNavigate()
  const { search } = useLocation()
  const { tcrAddress } = useParams()
  const chainId = useUrlChainId()
  const timestamp = useContext(WalletContext)?.timestamp
  const tcrViewContext = useContext(StandardTCRViewContext)
  const metaEvidence = tcrViewContext?.metaEvidence
  const challengePeriodDuration = tcrViewContext?.challengePeriodDuration
  const tcrError = tcrViewContext?.tcrError
  const submissionDeposit = tcrViewContext?.submissionDeposit
  const submissionBaseDeposit = tcrViewContext?.submissionBaseDeposit
  const submissionChallengeDeposit = tcrViewContext?.submissionChallengeDeposit
  const removalDeposit = tcrViewContext?.removalDeposit
  const removalChallengeDeposit = tcrViewContext?.removalChallengeDeposit
  const arbitrationCost = tcrViewContext?.arbitrationCost
  const arbitrator = tcrViewContext?.arbitrator
  const arbitratorExtraData = tcrViewContext?.arbitratorExtraData
  const governor = tcrViewContext?.governor
  const openAttachment = useAttachment()
  const now = useNow()
  const { layout, setLayout, layoutOptions } = useRegistryLayout('entries')
  const nativeSymbol = useNativeCurrency()
  const trust = useRegistryVerified(chainId, tcrAddress)

  // Sensitive entries show unless the reader hides them (round 7); their
  // choice is kept and restored below.
  const [nsfwFilterOn, setNSFWFilter] = useState(false)
  // The search box lives in the URL (?q=), so Back from an entry, a reload
  // or a shared link keeps it. Typing replaces the history entry: Back
  // leaves the list instead of undoing keystrokes.
  const itemSearch = listSearchFrom(search)
  const setItemSearch = (term: string) =>
    navigate({ search: withListSearch(search, term) }, { replace: true })
  // The term once typing pauses: what a whole-list search asks the indexer.
  // A search the URL already carries is asked at once.
  const [searchTerm, setSearchTerm] = useState(() => itemSearch.trim())
  useEffect(() => {
    const id = window.setTimeout(() => setSearchTerm(itemSearch.trim()), 350)
    return () => window.clearTimeout(id)
  }, [itemSearch])
  const [revealed, setRevealed] = useState<Set<string>>(() => new Set())
  const [decodedItems, setDecodedItems] = useState<SubgraphItem[] | undefined>(
    undefined,
  )

  const toggleNSFWFilter = useCallback((checked: boolean) => {
    setNSFWFilter(checked)
    localforage.setItem(NSFW_FILTER_KEY, checked)
  }, [])

  const seerMarketsData = useSeerMarketsData(
    chainId ?? 0,
    tcrAddress ?? '',
    decodedItems ?? [],
  ) as Record<string, SeerMarket | undefined>
  const { graphqlBatcher } = useGraphqlBatcher()

  const queryOptions = searchStrToFilterObjStandard(search)
  const { oldestFirst, page, disputedBefore } = queryOptions
  const registryId = tcrAddress?.toLowerCase()

  // The Network menu, on a list whose first identifier is a rich address. A
  // link's networks apply while the columns load (no second read once they
  // are in); a list that turns out to have no networks ignores them.
  const listColumns =
    metaEvidence?.address === tcrAddress
      ? metaEvidence?.metadata?.columns
      : undefined
  const hasNetworks = listHasNetworks(listColumns)
  const askedNetworks = networksFrom(search)
  const networks = listColumns && !hasNetworks ? [] : askedNetworks
  const networkKey = networks.join(',')
  // Rebuilt only when the URL or the networks it may use change.
  const itemsWhere = useMemo(
    () =>
      standardItemsWhere({
        registry: registryId,
        filters: searchStrToFilterObjStandard(search),
        networks: networkKey ? networkKey.split(',') : [],
      }),
    [registryId, search, networkKey],
  )

  // The registry-wide counters, kept across a refetch that comes back
  // without them, for this registry only.
  const countersKey = `${chainId}:${registryId}`
  const lastCounters = useRef<{ key: string; value: RegistryCounters }>()

  /*
   * A list longer than a page is searched whole, on the indexer's keyword
   * index (each entry's identifying fields), as the previous search bar
   * did; a one-page list is filtered where it is. The list's size comes
   * from the counters the last answer carried.
   */
  const knownTotal =
    lastCounters.current?.key === countersKey
      ? counterTotal(lastCounters.current.value)
      : undefined
  const wholeListSearch =
    searchTerm.length >= SEARCH_MIN &&
    (knownTotal === undefined || knownTotal > ITEMS_PER_PAGE)

  const queryVariables = useMemo(
    () =>
      standardItemsVariables({
        registry: registryId,
        filters: { page, oldestFirst },
        where: itemsWhere,
        term: wholeListSearch ? searchTerm : undefined,
      }),
    [page, oldestFirst, itemsWhere, registryId, wholeListSearch, searchTerm],
  )

  const itemsQuery = useQuery({
    queryKey: ['standardItems', queryVariables],
    queryFn: (): Promise<StandardItemsResult> =>
      graphqlBatcher.fetch({
        id: crypto.randomUUID(),
        document: STANDARD_ITEMS_QUERY,
        variables: queryVariables,
        chainId: chainId!,
      }),
    enabled: !!chainId,
    staleTime: STALE_TIME,
    // A page or filter change keeps this registry's last result on screen
    // until the next one lands; another registry never inherits it.
    placeholderData: (previous, previousQuery) =>
      (previousQuery?.queryKey[1] as { registryId?: string } | undefined)
        ?.registryId === registryId
        ? previous
        : undefined,
  })
  const refreshing = itemsQuery.isPlaceholderData && itemsQuery.isFetching
  // A whole-list search still waiting for the indexer's answer.
  const searchPending = wholeListSearch && itemsQuery.isPlaceholderData

  const freshCounters = itemsQuery.data?.lregistry ?? undefined
  if (freshCounters)
    lastCounters.current = { key: countersKey, value: freshCounters }
  const counters =
    freshCounters ??
    (lastCounters.current?.key === countersKey
      ? lastCounters.current.value
      : undefined)

  /** The list's live counters, by the status filter each one counts. */
  const counts = useMemo((): Record<string, number> | undefined => {
    if (!counters) return undefined
    return {
      absent: Number(counters.numberOfAbsent),
      registered: Number(counters.numberOfRegistered),
      submitted: Number(counters.numberOfRegistrationRequested),
      removalRequested: Number(counters.numberOfClearingRequested),
      challengedSubmissions: Number(counters.numberOfChallengedRegistrations),
      challengedRemovals: Number(counters.numberOfChallengedClearing),
    }
  }, [counters])
  const listTotal = counters && counterTotal(counters)

  // How many entries have been to court at least once, read only while that
  // view is open.
  const disputedBeforeQuery = useQuery({
    queryKey: ['standardDisputedBefore', chainId, registryId],
    queryFn: (): Promise<{ litems?: { itemID: string }[] }> =>
      graphqlBatcher.fetch({
        id: crypto.randomUUID(),
        document: STANDARD_DISPUTED_BEFORE_QUERY,
        variables: {
          registryId,
          limit: DISPUTED_BEFORE_LIMIT,
        },
        chainId: chainId!,
      }),
    enabled: !!chainId && !!tcrAddress && !!disputedBefore,
    staleTime: STALE_TIME,
  })
  const disputedBeforeCount = disputedBeforeQuery.data?.litems?.length
  const disputedBeforeCapped =
    !!disputedBefore &&
    disputedBeforeCount !== undefined &&
    disputedBeforeCount >= DISPUTED_BEFORE_LIMIT

  /* ---------- The views ---------- */

  // Every challenge raised on the list, for the tabs and the header. It is a
  // read of its own: the counters hold no challenges.
  const {
    summary,
    loading: summaryLoading,
    failed: summaryFailed,
  } = useStandardSummary({ chainId, registryId: tcrAddress })
  // A failed read is no summary at all, never a stale figure.
  const challenges = summaryFailed ? undefined : summary?.challenges

  // The counters do not split by network: with networks chosen no view shows
  // a count. Two statuses never overlap, so a view's count is their sum.
  const countOf = (filters: string[]) =>
    counts && !networkKey
      ? filters.reduce((sum, filter) => sum + (counts[filter] ?? 0), 0)
      : undefined
  const views: ListView[] = [
    {
      key: 'all',
      label: 'All',
      filters: [],
      count: networkKey ? undefined : listTotal,
    },
    {
      key: 'open',
      label: 'Open requests',
      filters: ['submitted', 'removalRequested'],
      tone: 'window',
      count: countOf(['submitted', 'removalRequested']),
      hint: 'Requests nobody has challenged yet',
    },
    {
      // Counted from the challenges themselves where they were read: the
      // counters drift (DESIGN.md, Data rules).
      key: 'court',
      label: 'In court',
      filters: ['challengedSubmissions', 'challengedRemovals'],
      tone: 'contested',
      count: networkKey
        ? undefined
        : (challenges?.inCourt ??
          (summaryLoading
            ? undefined
            : countOf(['challengedSubmissions', 'challengedRemovals']))),
      hint: 'Challenged, and not settled yet',
    },
    {
      key: 'registered',
      label: 'Registered',
      filters: ['registered'],
      tone: 'registered',
      count: countOf(['registered']),
    },
    {
      key: 'absent',
      label: 'Rejected or removed',
      filters: ['absent'],
      tone: 'off',
      count: countOf(['absent']),
    },
    {
      key: 'history',
      label: 'Previously disputed',
      filters: [FILTER_KEYS.DISPUTED_BEFORE],
      hint: 'Every entry that has been to court, whatever its status now',
    },
  ]
  const {
    view,
    filters: statusFilters,
    mixed,
  } = viewOf(views, (filter) => !!queryOptions[filter])
  const searchOf = (target: ListView) =>
    withFilters(search, views, target.filters)

  // An old link may mix two views: it is narrowed to the first, so the tab
  // and the entries agree.
  const narrowed = mixed ? withFilters(search, views, statusFilters) : undefined
  useEffect(() => {
    if (narrowed !== undefined)
      navigate({ search: narrowed }, { replace: true })
  }, [narrowed, navigate])

  /** Entries the filters leave; undefined while unknown, never 0 for that. */
  const itemCount = networkKey
    ? // The counters do not split by network: the pages say how many.
      undefined
    : disputedBefore
      ? disputedBeforeCount
      : statusFilters.length === 0
        ? listTotal
        : countOf(statusFilters)

  // A failed refetch keeps the rows already on screen (react-query keeps
  // its data): only a read with nothing to show fails the page.
  const listFailed = !!itemsQuery.error && !itemsQuery.data

  useEffect(() => {
    const data = itemsQuery.data
    if (!data || itemsQuery.isLoading) return
    // Prevents the background IPFS callback from overwriting items
    // if the user paginated/filtered before it resolved.
    let stale = false

    const addDecodedFields = (items: IndexedItem[]) =>
      items.map((item) => ({
        ...item,
        decodedData: item.props?.map(({ value }) => value) || [],
        mergedData: item.props || [],
      }))

    const transformItems = (items: IndexedItem[]) =>
      items.map((item) => readIndexedItem(item, Date.now() / 1000))

    // Render items immediately with whatever data the subgraph has.
    const itemsWithDecoded = addDecodedFields(data.litems ?? [])
    setDecodedItems(
      transformItems(itemsWithDecoded) as unknown as SubgraphItem[],
    )

    // HACK: the graph could have failed to include the props.
    // This may be because at indexing time, the IPFS file was not available.
    // In that case, we manually fetch the props in the background so one
    // broken item doesn't block the entire page from rendering.
    const needsIpfs = itemsWithDecoded.some((i) => i.decodedData.length === 0)
    if (needsIpfs)
      void (async () => {
        const results = await Promise.allSettled(
          itemsWithDecoded.map(async (i) => {
            if (i.decodedData.length === 0)
              try {
                const response = await fetch(parseIpfs(i.data))
                if (!response.ok) return { ...i, unread: true }
                const item = sanitizeItemFile(await response.json())
                if (!item) return { ...i, unread: true }
                const mergedData = item.columns.map((column: Column) => ({
                  label: column.label,
                  description: column.description,
                  type: column.type,
                  isIdentifier: column.isIdentifier,
                  value: item.values[column.label] ?? null,
                }))
                const decodedData = mergedData.map(
                  (d: { value?: unknown }) => d.value,
                )
                return { ...i, mergedData, decodedData, props: mergedData }
              } catch {
                return { ...i, unread: true }
              }

            return i
          }),
        )
        if (stale) return
        // Every promise has a try/catch returning the original item, so all settle as fulfilled.
        const patched = results.map(
          (r) =>
            (r as PromiseFulfilledResult<(typeof itemsWithDecoded)[number]>)
              .value,
        )
        setDecodedItems(transformItems(patched) as unknown as SubgraphItem[])
      })()

    return () => {
      stale = true
    }
  }, [itemsQuery.data, itemsQuery.isLoading])

  // Load NSFW user setting from localforage.
  useEffect(() => {
    void (async () => {
      try {
        const savedSetting = await localforage.getItem(NSFW_FILTER_KEY)
        if (typeof savedSetting === 'boolean') setNSFWFilter(savedSetting)
      } catch {
        // Storage can be blocked (private windows): keep the default.
      }
    })()
  }, [])

  // Pair every subgraph item with the list's columns and, for Seer, its market.
  const items = useMemo<RegistryItem[] | undefined>(() => {
    if (!metaEvidence || metaEvidence.address !== tcrAddress || !decodedItems)
      return undefined

    const columns = metaEvidence.metadata?.columns || []
    const seer =
      tcrAddress != null &&
      chainId != null &&
      isSeerRegistry(tcrAddress, chainId)

    return decodedItems.map((item: SubgraphItem) => {
      const decodedData = item.decodedData
      // The same field useSeerMarketsData looks the markets up by.
      const marketAddress =
        seer && (decodedData?.length ?? 0) > 1
          ? String(decodedData?.[1])
          : undefined
      const seerMarketData = marketAddress
        ? seerMarketsData[marketAddress.toLowerCase()]
        : undefined
      return {
        tcrData: { ...item, decodedData },
        columns: columns.map((col: Column, index: number) => ({
          value: decodedData && decodedData[index],
          ...col,
        })),
        errors: [],
        seerMarketData,
        seerMarketAddress: seerMarketData ? marketAddress : undefined,
      }
    })
  }, [metaEvidence, tcrAddress, decodedItems, chainId, seerMarketsData])

  const visibleItems = useMemo(() => {
    if (!items) return undefined

    // The indexer's answer is already the search. Until it lands, the
    // previous page stands in, so it is filtered like any page.
    const searchAnswered = wholeListSearch && !searchPending
    return items.filter(
      (item) => searchAnswered || itemMatchesSearch(item, itemSearch),
    )
  }, [itemSearch, items, wholeListSearch, searchPending])

  // A ?action= link (someone sent here with the values to submit) opens
  // the full-page submit form with those values in its URL, so the link
  // still fills the form after a reload. A badges list takes no entries
  // here: badges are retired. It acts when the link itself changes, once
  // the list's metadata says which kind it is.
  const actionLink = useMemo(() => {
    const link = readActionLink(search)
    return link ? JSON.stringify(link) : undefined
  }, [search])
  const connectedList =
    metaEvidence?.metadata && metaEvidence.address === tcrAddress
      ? Boolean(metaEvidence.metadata.isConnectedTCR)
      : undefined
  const handledLink = useRef<string | undefined>(undefined)
  useEffect(() => {
    if (actionLink === undefined || connectedList === undefined) return
    if (handledLink.current === actionLink) return
    handledLink.current = actionLink
    const link = JSON.parse(actionLink) as ReturnType<typeof readActionLink>
    if (connectedList || !chainId || !tcrAddress) return
    navigate(submitPathFor(chainId, tcrAddress, link), { replace: true })
  }, [actionLink, connectedList, chainId, tcrAddress, navigate])

  /* ---------- Derived copy and figures ---------- */

  const { metadata, fileURI } = metaEvidence || {}
  const { isTCRofTCRs, logoURI } = metadata || {}
  const tcrTitle = metadata?.tcrTitle ?? metadata?.title ?? metaEvidence?.title

  // "Export CSV": every entry the toolbar's filters and search match, on
  // every page (registry-export.ts standardExportScope). The search in the
  // URL is read at once; the page's own waits for typing to pause.
  const { exporting, exportList } = useRegistryExport()
  const onExport = () => {
    if (!chainId || !tcrAddress) return
    void exportList({
      kind: 'standard',
      chainId,
      registry: tcrAddress,
      title: tcrTitle,
      columns: listColumns,
      oldestFirst: !!oldestFirst,
      ...standardExportScope({
        where: itemsWhere,
        search: itemSearch,
        listTotal: knownTotal,
        filteredCount: disputedBeforeCapped ? undefined : itemCount,
        pageSize: ITEMS_PER_PAGE,
      }),
    })
  }
  const tcrDescription =
    metadata?.tcrDescription ??
    metadata?.description ??
    metaEvidence?.description
  const normalizedDescription = asSentence(tcrDescription)
  const rawItemName = metadata?.itemName ?? metaEvidence?.itemName
  const rawItemNamePlural =
    metadata?.itemNamePlural ?? metaEvidence?.itemNamePlural
  const itemName = sentenceCase(rawItemName ?? 'entry')
  // A list that names its items but not their plural gets a plain "s";
  // a list that names neither falls back to "entries", never "entrys".
  const itemNamePlural = sentenceCase(
    rawItemNamePlural ?? (rawItemName ? `${rawItemName}s` : 'entries'),
  )

  const fullSeoTitle = tcrTitle
    ? `${tcrTitle} | Kleros Curate`
    : unnamedTitle('List', tcrAddress)
  const fullSeoMetaDescription = metadata
    ? `Explore the ${tcrTitle} list on Kleros Curate: ${normalizedDescription}`
    : 'Explore curated lists on Kleros Curate.'
  useDocumentHead(
    truncateAtWord(fullSeoTitle, 60),
    truncateAtWord(fullSeoMetaDescription, 160),
  )

  const depositValue = (amount: BigNumber | undefined) =>
    amount ? (
      <ETHAmount
        amount={amount}
        decimals={18}
        displayUnit={` ${nativeSymbol}`}
      />
    ) : undefined
  const addressValue = (address: string | undefined) => {
    if (!address) return undefined
    const href = chainId
      ? getAddressPage({ networkId: chainId, address })
      : undefined
    return href ? (
      <AddressLink
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        title={address}
      >
        {truncateMiddle(address, 6, 4)}
        <CurateIcon name="external" size={14} aria-hidden />
        <SrOnly> (opens in a new tab)</SrOnly>
      </AddressLink>
    ) : (
      <span title={address}>{truncateMiddle(address, 6, 4)}</span>
    )
  }

  // Court and juror figures are only read from the extra data when the
  // list's arbitrator is this chain's Kleros arbitrator.
  const klerosArbitrator = chainId
    ? klerosAddresses[chainId]?.arbitrator
    : undefined
  const isKlerosArbitrator =
    !!klerosArbitrator &&
    !!arbitrator &&
    klerosArbitrator.toLowerCase() === arbitrator.toLowerCase()
  const court = isKlerosArbitrator
    ? decodeCourt(arbitratorExtraData)
    : undefined
  // The court by its name ("xDai Curation"), as the factory and the dispute
  // panel name it; its number only while the name loads or if it cannot be
  // read.
  const courtName = useCourtName(
    chainId,
    court ? Number(court.courtId) : undefined,
  )
  const courtTitle = court ? (courtName ?? `Court ${court.courtId}`) : undefined
  const jurorsLabel = court
    ? `${court.jurors} juror${court.jurors === '1' ? '' : 's'}`
    : undefined
  const courtLabel = court
    ? `${courtTitle} · ${jurorsLabel}`
    : arbitratorExtraData
      ? truncateMiddle(arbitratorExtraData, 10, 6)
      : undefined
  const challengePeriod = challengePeriodDuration
    ? formatDurationLong(challengePeriodDuration.toNumber())
    : undefined
  const submissionTotal = formatAmount(submissionDeposit, nativeSymbol)
  const submissionBase = formatAmount(submissionBaseDeposit, nativeSymbol)
  const arbitration = formatAmount(arbitrationCost, nativeSymbol)
  const challengeTotal = formatAmount(submissionChallengeDeposit, nativeSymbol)
  /** "30 xDAI base deposit + 21.6 xDAI arbitration cost", shown with every total. */
  const submissionBreakdown =
    submissionBase && arbitration
      ? `${submissionBase} base deposit + ${arbitration} arbitration cost`
      : undefined

  // What the header says that is not a count: how long a challenge can come,
  // and how often one was right, each once it is known.
  const facts: RegistryFact[] = [
    ...(challengePeriod
      ? [{ label: 'Challenge period', value: challengePeriod }]
      : []),
    ...(challenges && challenges.decided > 0
      ? [
          {
            label: 'Challengers won',
            value: wonOfDecided(challenges.won, challenges.decided),
            title: challenges.capped
              ? `Of the newest ${integer.format(CHALLENGE_CAP)} challenges, those the court has decided`
              : 'Of the challenges the court has decided',
          },
        ]
      : []),
  ]

  const parameters: RegistryParameter[] = [
    {
      label: 'Submission deposit',
      value: depositValue(submissionDeposit),
      hint: submissionBreakdown,
    },
    {
      label: 'Challenge deposit',
      value: depositValue(submissionChallengeDeposit),
    },
    { label: 'Removal deposit', value: depositValue(removalDeposit) },
    {
      label: 'Removal challenge deposit',
      value: depositValue(removalChallengeDeposit),
    },
    { label: 'Challenge period', value: challengePeriod },
    { label: 'Arbitration cost', value: depositValue(arbitrationCost) },
    { label: 'Court', value: courtLabel },
    { label: 'Arbitrator', value: addressValue(arbitrator) },
    // The governor is a person (or their multisig): their Curate profile,
    // where the lists they govern are, not the explorer.
    {
      label: 'Governor',
      value: governor ? <CuratorAddress address={governor} /> : undefined,
    },
  ]

  // One line per step, both sides: the submitter's deposit comes back, the
  // challenger who spots a mistake earns one; the jurors settle the rest.
  const explainerSteps: ExplainerStep[] = [
    {
      title: 'Follow the policy, get your deposit back',
      body: `${
        submissionTotal && submissionBreakdown
          ? `You send ${submissionTotal} = ${submissionBreakdown}.`
          : 'You send the base deposit plus the arbitration cost.'
      } If your ${itemName} follows the listing policy, it is registered and the deposit comes back in full.`,
    },
    {
      // A successful challenger nets the submitter's base deposit (the
      // round's pool, less the one arbitration cost) and gets their own back.
      title: 'Spot a mistake, earn a bounty',
      body: `Challenge a submission that breaks the policy ${
        challengePeriod
          ? `within ${challengePeriod}`
          : 'during its challenge period'
      }. If ${
        isKlerosArbitrator ? 'jurors agree' : 'the arbitrator agrees'
      }, you earn the submitter's ${
        submissionBase ? `${submissionBase} base deposit` : 'base deposit'
      } and your ${challengeTotal ?? 'challenge deposit'} comes back.`,
    },
    {
      title: isKlerosArbitrator
        ? 'Kleros jurors decide'
        : 'The arbitrator decides',
      body: `${
        court
          ? courtName
            ? `The Kleros ${courtPhrase(courtName)} draws ${jurorsLabel}.`
            : `Kleros court ${court.courtId} draws ${jurorsLabel}.`
          : isKlerosArbitrator
            ? 'A Kleros court rules on the listing policy.'
            : 'The list’s arbitrator rules on the listing policy.'
      } The side they agree with gets its deposit back plus the other side's, less the arbitration cost.`,
    },
  ]

  // A badges list (every Standard list came with one until 2026-11-26)
  // takes no new entries: badges are retired, and no page shows a badge.
  // Until the list's metadata says which it is, there is no button to press
  // (the header holds its place).
  const onPrimary =
    connectedList === false
      ? () => {
          if (chainId && tcrAddress)
            navigate(`/tcr/${chainId}/${tcrAddress}/submit`)
        }
      : undefined
  const policyUrl = storedFileUrl(fileURI)
  const onOpenPolicy = fileURI
    ? () => {
        if (policyUrl) openAttachment(policyUrl, true)
      }
    : undefined

  // Where a view holds both kinds of request, a menu splits them; and it
  // shows whenever a link has already narrowed the view to one of the two.
  const [submissionKey, removalKey] =
    view.filters.length === 2 ? view.filters : []
  const requests =
    submissionKey &&
    (statusFilters.length === 1 ||
      (!!counts?.[submissionKey] && !!counts[removalKey]))
      ? {
          value:
            statusFilters.length === 2
              ? ('all' as const)
              : statusFilters[0] === submissionKey
                ? ('submissions' as const)
                : ('removals' as const),
          submissions: countOf([submissionKey]),
          removals: countOf([removalKey]),
          onChange: (value: 'all' | 'submissions' | 'removals') =>
            navigate({
              search: withFilters(
                search,
                views,
                value === 'all'
                  ? view.filters
                  : [value === 'submissions' ? submissionKey : removalKey],
              ),
            }),
        }
      : undefined

  const setFilter = (filter: string, checked: boolean) =>
    navigate({
      search: updateStandardFilter({ prevQuery: search, filter, checked }),
    })

  // The pager sits at the foot of the list: a new page starts at its top.
  const toolbarRef = useRef<HTMLDivElement>(null)
  const goToPage = (newPage: number) => {
    const params = new URLSearchParams(search)
    params.set('page', String(newPage))
    navigate({ search: `?${params.toString()}` })
    scrollToToolbar(toolbarRef.current)
  }

  // Clears the search and every status filter and returns to page 1; the
  // sort order is a preference, not a filter, so it stays.
  const clearFilters = () =>
    navigate({ search: oldestFirst ? '?oldestFirst=true' : '' })

  const hasSeerMarkets =
    tcrAddress != null &&
    chainId != null &&
    isSeerRegistry(tcrAddress, chainId) &&
    Object.keys(seerMarketsData).length > 0
  const columns = useMemo(() => {
    const base = tableColumns((metadata?.columns ?? []) as V2Field[])
    // Seer registries also show each entry's market, fetched from Seer.
    return hasSeerMarkets
      ? [
          ...base,
          // It names the entry, so it leads the row; the address follows.
          { label: SEER_MARKET_LABEL, type: 'text', isIdentifier: true },
          { label: SEER_OUTCOMES_LABEL, type: 'text' },
        ]
      : base
  }, [metadata, hasSeerMarkets])

  const verifiedEntries = trust.listOfLists ? trust.verifiedSet : undefined
  // The column a list of lists keeps each list's address in.
  const listAddressLabel =
    (metadata?.columns ?? []).find(
      (column) =>
        typeof column.type === 'string' &&
        column.type.toLowerCase() === ItemTypes.GTCR_ADDRESS.toLowerCase(),
    )?.label ?? LIST_OF_LISTS_ADDRESS_LABEL
  const entries: EntryRow[] = useMemo(() => {
    if (!visibleItems || !tcrAddress) return []
    return visibleItems.map((item) => {
      const id = String(item.tcrData.itemID ?? item.tcrData.ID ?? '')
      const status = standardEntryStatus(
        item.tcrData,
        timestamp,
        challengePeriodDuration,
      )
      const fields: V2Field[] = [
        ...(item.tcrData.mergedData?.length
          ? item.tcrData.mergedData
          : item.columns),
      ]
      const market = item.seerMarketData
      if (market?.marketName) {
        fields.push({
          label: SEER_MARKET_LABEL,
          value: market.marketName,
          type: 'text',
          // It names the entry, where the list itself has only an address.
          isIdentifier: true,
        })
        // Every Seer market has an "Invalid result" outcome; like the Seer
        // details block, the list shows only the real answers.
        const outcomes = (market.outcomes ?? []).filter(
          (outcome) => outcome !== 'Invalid result',
        )
        if (outcomes.length > 0)
          fields.push({
            label: SEER_OUTCOMES_LABEL,
            value: outcomes.join(' · '),
            type: 'text',
          })
      }
      const outLinks =
        market?.marketName && item.seerMarketAddress && chainId
          ? {
              [SEER_MARKET_LABEL]: {
                href: seerMarketUrl(chainId, item.seerMarketAddress),
                label: 'Seer',
                title: 'Go to Seer',
              },
            }
          : undefined
      // A list of lists' row opens, and on the Kleros one carries the seal
      // of, the list its address field shows: matched by label, as the row
      // shows it (listOfListsEntryAddress says why nothing else may decide).
      const listAddress = isTCRofTCRs
        ? listOfListsEntryAddress(fields, listAddressLabel)
        : null
      const openListTo = listAddress
        ? `/tcr/${chainId}/${listAddress}`
        : undefined
      const pointsTo = verifiedEntries ? listOfListsEntryAddress(fields) : null
      const verified = !!pointsTo && !!verifiedEntries?.has(pointsTo)
      // An entry whose status is not known yet stays hidden too, so nothing
      // the filter covers shows before its status arrives.
      const hidden =
        nsfwFilterOn &&
        !revealed.has(id) &&
        (status?.code === undefined || HIDDEN_STATUS_CODES.has(status.code))
      return {
        id,
        href: `/tcr/${chainId}/${tcrAddress}/${id}`,
        fields,
        // A settled entry says since when.
        status: status && { ...status, since: settledAt(item.tcrData) },
        openListTo,
        verified,
        hidden,
        onReveal: hidden
          ? () => setRevealed((prev) => new Set(prev).add(id))
          : undefined,
        outLinks,
        problem: (item.tcrData as { unread?: boolean }).unread
          ? ENTRY_UNREAD
          : undefined,
      }
    })
  }, [
    visibleItems,
    tcrAddress,
    chainId,
    timestamp,
    challengePeriodDuration,
    isTCRofTCRs,
    listAddressLabel,
    verifiedEntries,
    nsfwFilterOn,
    revealed,
  ])

  /* ---------- Error states ---------- */

  if (!tcrAddress)
    return (
      <ErrorPage
        code="404"
        message="This list could not be found."
        tip="Check the address, and that the chain in the URL is the one the list lives on."
      />
    )

  // The list's file or its deposits and periods did not load: said, with a
  // retry, instead of a dead end or skeleton rows for ever (the rows' status
  // needs the challenge period).
  if (tcrViewContext?.metaEvidenceFailed || tcrViewContext?.paramsFailed)
    return (
      <ErrorPage
        code="Error"
        title="This list did not load"
        message={
          tcrViewContext.metaEvidenceFailed
            ? LIST_FILE_FAILED
            : LIST_SETTINGS_FAILED
        }
        onRetry={() =>
          void (tcrViewContext.metaEvidenceFailed
            ? tcrViewContext.retryMetaEvidence()
            : tcrViewContext.retryParams())
        }
      />
    )

  if (tcrError)
    return (
      <ErrorPage
        code="400"
        message={
          typeof tcrError === 'string'
            ? tcrError
            : 'This list could not be loaded.'
        }
      />
    )

  if (listFailed)
    return (
      <ErrorPage
        code="Error"
        title="This list did not load"
        message={LIST_LOAD_FAILED}
        onRetry={() => void itemsQuery.refetch()}
      />
    )

  // Statuses need the chain's clock and the challenge period; until both are
  // known the skeleton stays, so the sensitive-content filter never lets an
  // entry through early.
  const listLoading =
    itemsQuery.isLoading ||
    !metadata ||
    !visibleItems ||
    !timestamp ||
    !challengePeriodDuration
  const pageNumber = pageFrom(page)
  const pageItemCount = items?.length ?? 0
  // A total unknown (its read failed) or capped is a lower bound: what the
  // pages so far prove, and a full page offers one more, as on Stake. While
  // the count is still loading there are no pages yet.
  const countLoading = !!disputedBefore && disputedBeforeQuery.isLoading
  const countIsFloor = itemCount === undefined || disputedBeforeCapped
  const pageReach = (pageNumber - 1) * ITEMS_PER_PAGE + pageItemCount
  const pagerTotal = countLoading
    ? 0
    : countIsFloor
      ? Math.max(
          itemCount ?? 0,
          pageReach + (pageItemCount === ITEMS_PER_PAGE ? 1 : 0),
        )
      : itemCount
  // A whole-list search answers in one go: no pages while it is shown.
  const showPagination = pagerTotal > ITEMS_PER_PAGE && !wholeListSearch
  const searching = itemSearch.trim() !== ''
  // Until a term settles (or for a single character) the search filters
  // the page already loaded.
  const pageScopedSearch = pagerTotal > ITEMS_PER_PAGE && !wholeListSearch
  const searchCapped = wholeListSearch && pageItemCount >= SEARCH_LIMIT
  const networkActive = networks.length > 0
  const filtersActive =
    networkActive || !!disputedBefore || statusFilters.length > 0
  // The last page, when the total is exact.
  const pageCount = countIsFloor ? 0 : Math.ceil(itemCount / ITEMS_PER_PAGE)
  const plural = capitalizeFirstLetter(itemNamePlural)

  // What an empty filtered list says: the status, the networks, or both.
  const emptyFilterLine = () => {
    const where = networks.length === 1 ? 'that network' : 'those networks'
    if (disputedBefore)
      return networkActive
        ? `No ${itemName} on ${where} has been to court.`
        : `No ${itemName} on this list has been to court.`
    if (view.key === 'open')
      return networkActive
        ? `No ${itemName} on ${where} has an open request right now.`
        : `Every ${itemName} has been accepted or decided. New requests show up here.`
    if (statusFilters.length > 0)
      return networkActive
        ? `No ${itemName} on ${where} has this status right now.`
        : `No ${itemName} has this status right now.`
    return `No ${itemName} on this list is on ${where}.`
  }

  // Why the list is empty decides what it says and offers.
  const emptyView = ((): {
    title: string
    line?: string
    action?: React.ReactNode
  } => {
    if (pageNumber > 1 && pageItemCount === 0)
      return {
        title: `Page ${integer.format(pageNumber)} is past the end`,
        line:
          pageCount > 0
            ? `The last page is ${integer.format(pageCount)}.`
            : undefined,
        action: (
          <Button
            type="button"
            $variant="secondary"
            $size="sm"
            onClick={() => goToPage(1)}
          >
            Go to page 1
          </Button>
        ),
      }
    if (searching)
      return {
        title: `No ${itemNamePlural} match`,
        line: pageScopedSearch
          ? `The search covers the ${integer.format(pageItemCount)} ${itemNamePlural} on page ${integer.format(pageNumber)}.`
          : wholeListSearch
            ? 'Some listed entries can be missing from search.'
            : undefined,
        action: (
          <Button
            type="button"
            $variant="secondary"
            $size="sm"
            onClick={filtersActive ? clearFilters : () => setItemSearch('')}
          >
            {filtersActive ? 'Clear filters' : 'Clear search'}
          </Button>
        ),
      }
    if (filtersActive)
      return {
        title: `No ${itemNamePlural} match`,
        line: emptyFilterLine(),
        action: (
          <Button
            type="button"
            $variant="secondary"
            $size="sm"
            onClick={clearFilters}
          >
            Clear filters
          </Button>
        ),
      }
    // A badges list takes no entries (BADGES_RETIRED, in the header): no
    // invitation to submit, and no button that could not.
    if (listTotal === 0 && !onPrimary)
      return { title: `No ${itemNamePlural} yet` }
    if (listTotal === 0)
      return {
        title: `No ${itemNamePlural} yet`,
        line: 'Be the first to submit one.',
        action: (
          <Button
            type="button"
            $variant="secondary"
            $size="sm"
            onClick={onPrimary}
          >
            Submit {itemName}
          </Button>
        ),
      }
    return { title: `No ${itemNamePlural} to show` }
  })()

  // Over the open requests: what a challenge takes and what it pays.
  const stakes =
    view.key === 'open'
      ? openNote({
          deposits: (visibleItems ?? []).map(
            ({ tcrData }) =>
              (tcrData.requests?.[0] as IndexedRequest | undefined)?.deposit,
          ),
          challenge: [
            ...(counts?.submitted && statusFilters.includes('submitted')
              ? [submissionChallengeDeposit]
              : []),
            ...(counts?.removalRequested &&
            statusFilters.includes('removalRequested')
              ? [removalChallengeDeposit]
              : []),
          ],
          jurors: isKlerosArbitrator,
          format: (amount) => formatAmount(amount, nativeSymbol),
        })
      : undefined

  // Which of the entries this page holds, and of how many.
  const firstShown = (pageNumber - 1) * ITEMS_PER_PAGE + 1
  const range =
    !listLoading && !searching && pageItemCount > 0 && !countLoading
      ? `${integer.format(firstShown)}–${integer.format(pageReach)} of ${
          countIsFloor
            ? pageItemCount === ITEMS_PER_PAGE
              ? `at least ${integer.format(Math.max(itemCount ?? 0, pageReach))}`
              : integer.format(pageReach)
            : integer.format(Math.max(itemCount, pageReach))
        } ${itemNamePlural}`
      : undefined

  return (
    <Page>
      <RegistryHeader
        title={tcrTitle}
        description={
          normalizedDescription
            ? capitalizeFirstLetter(normalizedDescription)
            : undefined
        }
        logoURI={logoURI}
        chainId={chainId ?? undefined}
        address={tcrAddress}
        // A former list of lists is neither Verified nor a Community list:
        // it carries no trust tag.
        verified={
          succeededListOfLists(chainId, tcrAddress) ? undefined : trust.verified
        }
        listOfLists={trust.listOfLists}
        kind="standard"
        itemName={itemName}
        primaryLabel={`Submit ${itemName}`}
        primaryAmount={
          submissionDeposit ? (
            <span title={submissionBreakdown}>
              {depositValue(submissionDeposit)}
            </span>
          ) : undefined
        }
        onPrimary={onPrimary}
        primaryPending={connectedList === undefined}
        depositNote={connectedList ? BADGES_RETIRED : undefined}
        policyURI={fileURI}
        onOpenPolicy={onOpenPolicy}
        review={
          counts && chainId && MAINNET_CHAIN_IDS.includes(chainId)
            ? {
                href: `/review?list=${chainId}:${registryId}`,
                count: counts.submitted + counts.removalRequested,
              }
            : undefined
        }
        facts={facts}
        parameters={parameters}
        // Keyed under the kind's old name, so readers keep their open state.
        explainerId={`registry-light-${tcrAddress.toLowerCase()}`}
        explainerHeading="A deposit you get back, a bounty for spotting mistakes."
        explainerSteps={explainerSteps}
        loading={!metadata || (!counters && itemsQuery.isFetching)}
        // The governor the context reads on the list's own chain, so a
        // governor whose wallet is on another chain still sees the control.
        // It waits for the list's file as well: the control takes the list's
        // name and logo when it first reads the parameters, and keeps them.
        governance={
          chainId ? (
            <ListGovernance
              chainId={chainId}
              address={tcrAddress}
              kind="standard"
              title={tcrTitle}
              logoURI={logoURI}
              governor={metaEvidence ? governor : undefined}
              onSaved={() => {
                void tcrViewContext?.retryParams()
                void tcrViewContext?.retryMetaEvidence()
              }}
            />
          ) : undefined
        }
      />

      <Views ref={toolbarRef}>
        <ViewTabs views={views} current={view.key} searchOf={searchOf} />
        <RegistryToolbar
          search={itemSearch}
          onSearch={setItemSearch}
          placeholder={`Search ${itemNamePlural}`}
          // Not until the answer is in: a search never reads "0" while it runs.
          found={listLoading || searchPending ? undefined : visibleItems.length}
          foundCapped={wholeListSearch && pageItemCount >= SEARCH_LIMIT}
          total={wholeListSearch && !networkKey ? view.count : undefined}
          requests={requests}
          networks={hasNetworks ? networks : undefined}
          onNetworkToggle={(key) =>
            navigate({ search: withNetworkToggled(search, key) })
          }
          sort={oldestFirst ? 'oldest' : 'newest'}
          onSortChange={(sort) => setFilter('oldestFirst', sort === 'oldest')}
          // Every request of a list has the same time: the oldest ends first.
          oldestLabel={view.key === 'open' ? 'Closing soonest' : 'Oldest'}
          layout={layout}
          onLayoutChange={setLayout}
          layoutOptions={layoutOptions}
          nsfwFilter={nsfwFilterOn}
          onNsfwChange={toggleNSFWFilter}
          sensitiveHint={`Challenged, rejected and removed ${itemNamePlural} stay covered until you open them.`}
          onExport={chainId && tcrAddress ? onExport : undefined}
          exporting={exporting}
          // The file takes the list's name and columns from its MetaEvidence.
          exportPending={metaEvidence?.address !== tcrAddress}
        />
        {stakes && !listLoading && <Stakes>{stakes}</Stakes>}
      </Views>

      <Entries
        aria-label={plural}
        aria-busy={listLoading || itemsQuery.isFetching}
        data-refreshing={refreshing && !listLoading}
      >
        {listLoading ? (
          <RegistryListSkeleton layout={layout} />
        ) : entries.length === 0 ? (
          <RegistryEmpty
            title={emptyView.title}
            line={emptyView.line}
            action={emptyView.action}
          />
        ) : (
          <EntryList
            layout={layout}
            entries={entries}
            columns={columns}
            now={now}
            itemName={itemName}
            itemNamePlural={itemNamePlural}
          />
        )}
        {searchCapped ? (
          <Footer>
            <Small $muted>
              The first {integer.format(SEARCH_LIMIT)} matches. A longer search
              narrows them down.
            </Small>
          </Footer>
        ) : (
          (range || showPagination) && (
            <Footer>
              <Small $muted>{range}</Small>
              {showPagination && (
                <Pagination
                  total={pagerTotal}
                  current={pageNumber}
                  pageSize={ITEMS_PER_PAGE}
                  onChange={goToPage}
                />
              )}
            </Footer>
          )
        )}
      </Entries>
    </Page>
  )
}

export default Items
