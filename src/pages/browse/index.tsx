import React, { useEffect, useMemo, useRef, useState } from 'react'
import styled from 'styled-components'
import { Link, useSearchParams } from 'react-router-dom'
import useDocumentHead from 'hooks/use-document-head'
import useNow from 'hooks/use-now'
import { formatAgo } from 'utils/time'
import {
  Button,
  EmptyState,
  Page,
  SelectMenu,
  SkeletonBlock,
  Small,
  Surface,
  VisuallyHidden,
} from 'components/curate/primitives'
import type { ListView } from 'components/curate/list-views'
import { ViewTabs } from 'components/curate/view-tabs'
import {
  Toolbar,
  ToolbarEnd,
  ToolbarSearch,
  scrollToToolbar,
} from 'components/curate/toolbar'
import {
  COMMUNITY_LABEL,
  COMMUNITY_LISTS_LABEL,
  VERIFIED_EXPLANATION,
  VERIFIED_LABEL,
  VERIFIED_LISTS_LABEL,
  VerifiedBadge,
} from 'components/curate/verified-badge'
import { Pagination } from 'components/ui'
import { formatInt } from 'pages/dashboard/board-rows'
import { LoadStateLine, loadState } from 'pages/dashboard/load-state'
import { isLiveLoad } from 'pages/dashboard/query'
import type { RegistryKind } from 'pages/dashboard/types'
import { MAINNET_CHAIN_IDS, TESTNET_CHAIN_IDS } from 'pages/dashboard/view'
import { ListRows, ListRowsSkeleton } from './lists'
import { BrowseRail } from './rail'
import { useCompletedRegistries } from './metadata'
import { useLists } from './use-lists'
import {
  KIND_OPTIONS,
  PAGE_SIZE,
  SORT_OPTIONS,
  VERIFICATION_CHAIN_IDS,
  chainName,
  filterRegistries,
  inScope,
  parseChains,
  parseKinds,
  parsePage,
  parseSort,
  parseTrust,
  scopeChainIds,
  scopeText,
  sortRegistries,
  summarize,
  trustParam,
  type BrowseSort,
  type TrustMode,
} from './view'

/*
 * Browse (/browse): every list the indexers know, across chains. The figures
 * of the chosen chains in one line, then which lists as tabs with their
 * counts (Kleros Verified, Community or all) and what that means, one
 * toolbar, and the lists as a table with the latest requests beside it
 * (rail.tsx). The counts follow the search, so a name
 * that is only a Community list shows where it is. The chain is chosen in
 * the app bar through ?chain. Every figure is read from the data.
 */

const Head = styled.header`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 16px;
  margin-bottom: 14px;
`

const Title = styled.h1`
  margin: 0;
  color: var(--color-text);
  font-family: var(--font-display);
  font-size: 32px;
  line-height: 36px;
  font-weight: 500;
  letter-spacing: -0.03em;

  @media (max-width: 720px) {
    font-size: 26px;
    line-height: 32px;
  }
`

/** The review page reads the mainnets only: a testnet's figure is no link. */
const OpenRequests = ({
  chains,
  count,
}: {
  chains: number[]
  count: number
}) => {
  const figure = (
    <span>
      <b>{formatInt(count)}</b> open {count === 1 ? 'request' : 'requests'}
    </span>
  )
  if (chains.some((chainId) => !MAINNET_CHAIN_IDS.includes(chainId)))
    return figure
  return (
    <Link
      to={`/review${chains.length > 0 ? `?chain=${chains.join(',')}` : ''}`}
    >
      {figure}
    </Link>
  )
}

/*
 * The figures, a dot between them. A figure that starts a line has its dot in
 * the strip that is clipped off, so no line begins with one.
 */
const Facts = styled.p`
  display: flex;
  flex: 1 0 100%;
  flex-wrap: wrap;
  align-items: center;
  min-height: 24px;
  margin: 0 0 0 -20px;
  color: var(--color-muted);
  font-size: var(--fs-body);
  line-height: 24px;
  clip-path: inset(-4px -4px -4px 14px);

  b {
    color: var(--color-text);
    font-weight: 500;
    font-variant-numeric: tabular-nums;
  }

  > * {
    margin-left: 20px;
  }

  > * + * {
    position: relative;
  }

  > * + *::before {
    content: '·';
    /* Seen, never read out as part of the figure's name. */
    content: '·' / '';
    position: absolute;
    left: -12px;
    color: var(--color-faint);
  }

  a {
    color: inherit;
    text-decoration: none;
  }

  a > span {
    text-decoration: underline;
    text-decoration-color: var(--color-border-strong);
    text-underline-offset: 4px;
    transition: text-decoration-color var(--motion);
  }

  a:hover > span {
    color: var(--color-text);
    text-decoration-color: currentColor;
  }

  a:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 2px;
    border-radius: 4px;
  }
`

/* The figures to come: the lines they will take. */
const FactsSkeleton = styled.div`
  display: grid;
  flex: 1 0 100%;
  align-items: center;
  height: 24px;

  > :last-child {
    display: none;
  }

  @media (max-width: 580px) {
    height: 48px;

    > :last-child {
      display: block;
    }
  }
`

/* What the chosen lists are, and how to be one of them. */
const Note = styled.p`
  margin: 14px 0 0;
  color: var(--color-muted);
  font-size: 13px;
  line-height: 20px;
  text-wrap: pretty;

  a {
    color: var(--color-text);
    text-decoration: underline;
    text-decoration-color: var(--color-border-strong);
    text-underline-offset: 3px;
  }

  a:hover {
    text-decoration-color: currentColor;
  }

  svg {
    vertical-align: -3px;
  }
`

const Missing = styled.p`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 12px;
  margin: 0 0 14px;
  color: var(--color-text);
  font-size: var(--fs-small);
  line-height: 32px;
`

/* The table, and beside it what is new and how to be verified. */
const Split = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) 304px;
  align-items: start;
  gap: 24px;

  @media (max-width: 1100px) {
    grid-template-columns: minmax(0, 1fr);
  }
`

const Footer = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px 16px;
  margin-top: 16px;
`

const conjunction = new Intl.ListFormat('en-GB', {
  style: 'long',
  type: 'conjunction',
})
const listNames = (chainIds: number[]) =>
  conjunction.format([...new Set(chainIds)].map(chainName))

/** "Kleros Verified lists", "Community list", "lists". */
const listsLabel = (mode: TrustMode, count: number): string => {
  const one = count === 1
  if (mode === 'verified')
    return one ? `${VERIFIED_LABEL} list` : VERIFIED_LISTS_LABEL
  if (mode === 'community')
    return one ? `${COMMUNITY_LABEL} list` : COMMUNITY_LISTS_LABEL
  return one ? 'list' : 'lists'
}

/**
 * Where to look when a choice finds nothing: the other choice, and All, the
 * only one with the Kleros lists of lists (countsAsVerifiedList) and the
 * lists whose standing is unknown. All has nowhere else.
 */
const otherTrustModes = (mode: TrustMode): TrustMode[] =>
  mode === 'verified'
    ? ['community', 'all']
    : mode === 'community'
      ? ['verified', 'all']
      : []

/** Requests in the feed beside the table. */
const LATEST = 5

const TRUST_MODES: TrustMode[] = ['verified', 'community', 'all']

const BrowsePage = () => {
  useDocumentHead(
    'Browse lists | Kleros Curate',
    'Browse Kleros Verified and Community Curate lists on Ethereum and Gnosis, and on the Sepolia testnet.',
  )
  const [searchParams, setSearchParams] = useSearchParams()
  const chainParam = searchParams.get('chain')
  const chains = useMemo(() => parseChains(chainParam), [chainParam])
  const trust = parseTrust(searchParams.get('trust'))
  const kindParam = searchParams.get('kind')
  const kinds = useMemo(() => parseKinds(kindParam), [kindParam])
  const sort = parseSort(searchParams.get('sort'))
  const search = searchParams.get('q') || ''
  const requestedPage = parsePage(searchParams.get('page'))
  const now = useNow(30_000)

  // The testnet is also asked once when a choice finds nothing on the
  // mainnets, so the page can say whether the testnet has it.
  const testnetShown = chains.some((chainId) =>
    TESTNET_CHAIN_IDS.includes(chainId),
  )
  const [testnetAsked, setTestnetAsked] = useState(false)
  const {
    lists,
    activities,
    mainnetsLoaded,
    generatedAt,
    unanswered,
    loading,
    failed: loadFailed,
    refreshing,
    listsMissing,
    standingMissing,
    retry,
  } = useLists({ chains, testnetShown, testnetAsked })

  const paramsWith = (updates: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams)
    Object.entries(updates).forEach(([key, value]) => {
      if (value) next.set(key, value)
      else next.delete(key)
    })
    return next
  }
  const setParam = (updates: Record<string, string | null>) =>
    setSearchParams(paramsWith(updates), { replace: true })
  const setSort = (value: BrowseSort) =>
    setParam({
      sort: value === 'recent-submission' ? null : value,
      page: null,
    })

  // A new page starts at the top of the table, not at the pager just used.
  const toolbarRef = useRef<HTMLDivElement>(null)
  const goToPage = (page: number) => {
    setParam({ page: page === 1 ? null : String(page) })
    scrollToToolbar(toolbarRef.current)
  }

  // Any filter change returns to the first page, including changes made
  // elsewhere (the app bar's chain chip, back and forward navigation).
  const filterKey = `${chainParam ?? ''}|${trust}|${kindParam ?? ''}|${sort}|${search}`
  const lastFilterKey = useRef(filterKey)
  useEffect(() => {
    if (lastFilterKey.current === filterKey) return
    lastFilterKey.current = filterKey
    if (!searchParams.get('page')) return
    const next = new URLSearchParams(searchParams)
    next.delete('page')
    setSearchParams(next, { replace: true })
  }, [filterKey, searchParams, setSearchParams])

  // What each tab would show, with the search and the type as they are.
  const found = useMemo(() => {
    const by = (mode: TrustMode) =>
      filterRegistries(lists, { chains, trust: mode, kinds, search })
    return {
      verified: by('verified'),
      community: by('community'),
      all: by('all'),
    }
  }, [lists, chains, kinds, search])
  const shown = useMemo(
    () => sortRegistries(found[trust], sort),
    [found, trust, sort],
  )
  // With nothing in this choice, where the search does match: the other
  // choice when it holds every match, else All (a Community list named like
  // the list of lists must not stand in for it).
  const elsewhere = useMemo(() => {
    if (shown.length > 0) return null
    const others = otherTrustModes(trust).map((mode) => ({
      trust: mode,
      count: found[mode].length,
    }))
    const most = Math.max(0, ...others.map((match) => match.count))
    return most > 0
      ? (others.find((match) => match.count === most) ?? null)
      : null
  }, [found, shown.length, trust])
  // "All chains" leaves the testnet out: a search that matches only there
  // says so and offers it, in this choice first, else in the others.
  const onTestnet = useMemo(() => {
    if (shown.length > 0 || elsewhere || chains.length > 0) return null
    for (const mode of [trust, ...otherTrustModes(trust)]) {
      const count = filterRegistries(lists, {
        chains: TESTNET_CHAIN_IDS,
        trust: mode,
        kinds,
        search,
      }).length
      if (count > 0) return { trust: mode, count }
    }
    return null
  }, [lists, shown.length, elsewhere, chains.length, trust, kinds, search])
  const nothingOnMainnets =
    mainnetsLoaded && chains.length === 0 && shown.length === 0 && !elsewhere
  useEffect(() => {
    if (nothingOnMainnets) setTestnetAsked(true)
  }, [nothingOnMainnets])

  const pageCount = Math.max(1, Math.ceil(shown.length / PAGE_SIZE))
  const page = Math.min(requestedPage, pageCount)
  const visible = useMemo(
    () => shown.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [shown, page],
  )
  // The lists on screen, completed from their own metadata where the load
  // left out a logo or a description.
  const latest = useMemo(
    () =>
      (activities ?? [])
        .filter((activity) => inScope(chains, activity.chainId))
        .slice(0, LATEST),
    [activities, chains],
  )
  const onScreen = useMemo(() => {
    const active = new Set(
      latest.map((entry) => `${entry.chainId}:${entry.registryAddress}`),
    )
    return [
      ...new Set([
        ...visible,
        ...lists.filter((list) =>
          active.has(`${list.chainId}:${list.address}`),
        ),
      ]),
    ]
  }, [visible, lists, latest])
  const complete = useCompletedRegistries(onScreen)
  const rows = visible.map(complete)

  const figures = useMemo(() => summarize(lists, chains), [lists, chains])
  const scope = scopeText(chains)
  const failed = (loadFailed && generatedAt === undefined) || unanswered
  // What the table lacks: a chain's lists, or (for Kleros Verified and
  // Community) which of its lists are which.
  const standingUnknown = [...listsMissing, ...standingMissing]
  const missing = trust === 'all' ? listsMissing : standingUnknown

  const views = TRUST_MODES.map((mode): ListView & { mode: TrustMode } => {
    // A count that may be short is not given.
    const unknown =
      mode === 'all' ? listsMissing.length > 0 : standingUnknown.length > 0
    return {
      key: mode,
      mode,
      label:
        mode === 'verified'
          ? VERIFIED_LABEL
          : mode === 'community'
            ? COMMUNITY_LABEL
            : 'All',
      icon: mode === 'verified' && <VerifiedBadge size={15} decorative />,
      filters: [],
      count: loading || failed || unknown ? undefined : found[mode].length,
    }
  })

  // Neither Kleros Verified nor Community: why those two add up to less.
  const listsOfLists = views.every(({ count }) => count !== undefined)
    ? found.all.length - found.verified.length - found.community.length
    : 0

  const scopedVerification = VERIFICATION_CHAIN_IDS.filter((chainId) =>
    scopeChainIds(chains).includes(chainId),
  )
  const verificationChains =
    scopedVerification.length > 0 ? scopedVerification : VERIFICATION_CHAIN_IDS
  const empty = (
    title: string,
    action: React.ReactNode,
    text?: string,
    icon: 'filter' | 'registry' = 'filter',
  ): React.ReactNode => (
    <Surface $padding="none">
      <EmptyState icon={icon} title={title} action={action}>
        {text}
      </EmptyState>
    </Surface>
  )
  const tryAgain = (
    <Button type="button" $variant="secondary" $size="sm" onClick={retry}>
      Try again
    </Button>
  )

  return (
    <Page>
      <Head>
        <Title>Lists</Title>
        <LoadStateLine
          state={loadState({
            loaded: generatedAt !== undefined,
            failed: loadFailed,
            unanswered,
            partial: standingUnknown.length > 0,
            live: generatedAt !== undefined && isLiveLoad(generatedAt, now),
          })}
          refreshing={refreshing}
          partialNames={listNames(standingUnknown)}
          updated={
            generatedAt !== undefined &&
            !unanswered &&
            standingUnknown.length === 0
              ? `updated ${formatAgo(Math.floor(generatedAt / 1000), now)}`
              : undefined
          }
        />
        {loading ? (
          <FactsSkeleton aria-hidden>
            <SkeletonBlock $height="12px" $width="min(400px, 78%)" />
            <SkeletonBlock $height="12px" $width="66%" />
          </FactsSkeleton>
        ) : (
          <Facts>
            {failed || listsMissing.length > 0 ? (
              <span>Every Curate list on {scope}</span>
            ) : (
              <>
                <span>
                  <b>{formatInt(figures.entries)}</b>{' '}
                  {figures.entries === 1 ? 'entry' : 'entries'} on {scope}
                </span>
                {figures.open === 0 ? (
                  <span>no open requests</span>
                ) : (
                  <OpenRequests chains={chains} count={figures.open} />
                )}
                {figures.inCourt > 0 && (
                  <span>
                    <b>{formatInt(figures.inCourt)}</b> in court
                  </span>
                )}
              </>
            )}
          </Facts>
        )}
      </Head>

      <ViewTabs
        label="Which lists"
        views={views}
        current={trust}
        counting={loading}
        searchOf={(view) =>
          paramsWith({
            trust: trustParam(view.key as TrustMode),
            page: null,
          }).toString()
        }
      />
      <Note aria-live="polite">
        {trust === 'verified' ? (
          VERIFIED_EXPLANATION
        ) : trust === 'community' ? (
          <>
            Not on the Kleros list of lists. Anyone can{' '}
            <Link to="/launch">launch a list</Link>, so read its policy before
            you rely on it.
          </>
        ) : (
          <>
            Every list, with <VerifiedBadge size={15} decorative />
            <VisuallyHidden>a seal</VisuallyHidden> on the {VERIFIED_LABEL}{' '}
            ones.
            {listsOfLists > 0 &&
              ` ${formatInt(listsOfLists)} ${
                listsOfLists === 1 ? 'is a list' : 'are lists'
              } of other lists, counted only here.`}
          </>
        )}
      </Note>

      <Split>
        <section aria-label="Lists">
          <Toolbar ref={toolbarRef} role="region" aria-label="Filters">
            <ToolbarSearch
              value={search}
              onChange={(value) => setParam({ q: value || null, page: null })}
              placeholder="Search name, address or chain"
            />
            <SelectMenu<RegistryKind | 'all'>
              label="Type"
              value={kinds.length === 1 ? kinds[0] : 'all'}
              options={KIND_OPTIONS}
              menuWidth={296}
              onChange={(value) =>
                setParam({ kind: value === 'all' ? null : value, page: null })
              }
            />
            <ToolbarEnd>
              <SelectMenu<BrowseSort>
                label="Sort"
                value={sort}
                options={SORT_OPTIONS}
                menuWidth={248}
                align="end"
                onChange={setSort}
              />
            </ToolbarEnd>
          </Toolbar>
          <VisuallyHidden role="status">
            {search && !loading && !failed
              ? `${formatInt(shown.length)} ${listsLabel(trust, shown.length)} found`
              : ''}
          </VisuallyHidden>

          {!loading && !failed && missing.length > 0 && shown.length > 0 && (
            <Missing>
              Some lists on {listNames(missing)} did not load. {tryAgain}
            </Missing>
          )}

          {loading ? (
            <ListRowsSkeleton />
          ) : failed ? (
            empty(
              'Lists could not be loaded',
              tryAgain,
              'The indexers did not answer. Check your connection and try again.',
              'registry',
            )
          ) : shown.length > 0 ? (
            <ListRows lists={rows} sort={sort} onSort={setSort} now={now} />
          ) : missing.length > 0 ? (
            empty(
              `The lists on ${listNames(missing)} did not load`,
              tryAgain,
              undefined,
              'registry',
            )
          ) : elsewhere ? (
            empty(
              `No ${listsLabel(trust, 2)} match`,
              <Button
                type="button"
                $size="sm"
                onClick={() =>
                  setParam({ trust: trustParam(elsewhere.trust), page: null })
                }
              >
                Show {formatInt(elsewhere.count)}{' '}
                {listsLabel(elsewhere.trust, elsewhere.count)}
              </Button>,
            )
          ) : onTestnet ? (
            empty(
              'None on Ethereum or Gnosis',
              <Button
                type="button"
                $size="sm"
                onClick={() =>
                  setParam({
                    chain: TESTNET_CHAIN_IDS.join(','),
                    trust: trustParam(onTestnet.trust),
                    page: null,
                  })
                }
              >
                Show {formatInt(onTestnet.count)}{' '}
                {listsLabel(onTestnet.trust, onTestnet.count)} on the{' '}
                {listNames(TESTNET_CHAIN_IDS)} testnet
              </Button>,
            )
          ) : (
            empty(
              'No lists match',
              <Button
                type="button"
                $variant="secondary"
                $size="sm"
                onClick={() =>
                  setParam({
                    q: null,
                    trust: null,
                    kind: null,
                    chain: null,
                    page: null,
                  })
                }
              >
                Clear filters
              </Button>,
              'Change the search, the chain or a filter.',
            )
          )}

          {!loading && !failed && shown.length > PAGE_SIZE && (
            <Footer>
              <Small $muted>
                {formatInt((page - 1) * PAGE_SIZE + 1)}–
                {formatInt(Math.min(page * PAGE_SIZE, shown.length))} of{' '}
                {formatInt(shown.length)} {listsLabel(trust, shown.length)}
              </Small>
              <Pagination
                current={page}
                pageSize={PAGE_SIZE}
                total={shown.length}
                onChange={goToPage}
              />
            </Footer>
          )}
        </section>
        <BrowseRail
          lists={lists}
          complete={complete}
          latest={latest}
          verificationChains={verificationChains}
          loading={loading}
          failed={failed}
          now={now}
        />
      </Split>
    </Page>
  )
}

export default BrowsePage
