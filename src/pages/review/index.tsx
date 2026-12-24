import React, {
  useCallback,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import styled from 'styled-components'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useAccount } from 'wagmi'
import AttachmentDisplay from 'components/attachment-display'
import { CurateIcon } from 'components/curate/icons'
import { ListChips } from 'components/curate/list-chips'
import {
  Button,
  ButtonLink,
  EmptyState,
  Page,
  SkeletonBlock,
  Small,
  Surface,
  VisuallyHidden,
  truncateMiddle,
} from 'components/curate/primitives'
import { useAttachmentPlace } from 'hooks/use-attachment'
import useDocumentHead from 'hooks/use-document-head'
import useNow from 'hooks/use-now'
import { PageChainProvider } from 'hooks/use-url-chain-id'
import { chainNames } from 'pages/address/view'
import { parseChains } from 'pages/browse/view'
import { formatCoin } from 'pages/dashboard/board-rows'
import { MAINNET_CHAIN_IDS } from 'pages/dashboard/view'
import { appBarHeight, useMediaQuery } from 'pages/guide/hooks'
import { getAllowedAttachmentUrl } from 'utils/url-validation'
import { useChecked } from './checked'
import {
  OPEN_ENTRIES_FRESH_MS,
  OPEN_ENTRIES_LIMIT,
  listKey,
  useListLogos,
  useListPeriods,
  useNewSubmitters,
  useOpenEntries,
} from './data'
import { Detail, DetailSkeleton } from './detail'
import { QUEUE_PAGE, Queue } from './queue'
import { useShortcuts, type Shortcut } from './shortcuts'
import {
  bountiesByChain,
  countLists,
  matchesSearch,
  nextUnchecked,
  parseEntryKey,
  reviewRows,
  sortRows,
  type ReviewRow,
  type ReviewSort,
} from './view'

/*
 * Review (/review): every request that can still be challenged, on every
 * list, one after another. The queue is on the left and the entry it opens
 * on the right, whole, so going through hundreds of them takes no page
 * loads and no going back. On a narrow screen the queue is the page, and an
 * entry takes its place until the reader goes back.
 *
 * Everything the page is showing is in its address (the list, the order,
 * the search and the entry), so a link opens the same thing for somebody
 * else. The marks of what was checked are the reader's own and stay in
 * their browser (checked.ts). A challenge itself is made on the entry's
 * page, where its dialog and its evidence form are.
 */

const integer = new Intl.NumberFormat('en-US')

const Head = styled.header`
  margin-bottom: 18px;
`

const Title = styled.h1`
  margin: 0;
  color: var(--color-text);
  font-family: var(--font-display);
  font-size: clamp(28px, 1vw + 22px, 36px);
  line-height: 1.12;
  font-weight: 500;
  letter-spacing: -0.03em;
`

const Lede = styled.p`
  margin: 6px 0 0;
  max-width: 84ch;
  color: var(--color-muted);
  font-size: var(--fs-body);
  line-height: 22px;
  text-wrap: pretty;

  b {
    color: var(--color-text);
    font-weight: 500;
    font-variant-numeric: tabular-nums;
  }

  a {
    color: var(--color-text);
    text-decoration: underline;
    text-decoration-color: var(--color-border-strong);
    text-underline-offset: 3px;
    white-space: nowrap;
  }

  a:hover {
    color: var(--color-primary);
    text-decoration-color: currentColor;
  }
`

const Quiet = styled(Link)`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 24px;
  color: var(--color-muted);
  font-size: var(--fs-small);
  text-decoration: none;
  white-space: nowrap;

  &:hover {
    color: var(--color-text);
  }

  &:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 2px;
    border-radius: 4px;
  }
`

const Chips = styled(ListChips)`
  --chip-name: 22em;
  margin-bottom: 16px;
`

const Columns = styled.div`
  display: grid;
  grid-template-columns: minmax(320px, 384px) minmax(0, 1fr);
  align-items: start;
  gap: 16px;

  /* A small laptop gives the entry the room a whole address takes. */
  @media (max-width: 1180px) {
    grid-template-columns: 332px minmax(0, 1fr);
  }

  @media (max-width: 1000px) {
    grid-template-columns: minmax(0, 1fr);
  }
`

const Choices = styled.div`
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
`

const Foot = styled.p`
  display: flex;
  flex-wrap: wrap;
  gap: 4px 24px;
  margin: 16px 4px 0;
`

const WIDE = '(min-width: 1001px)'

const Review = () => {
  useDocumentHead(
    'Review open entries | Kleros Curate',
    'Every Kleros Curate entry that can still be challenged, with its fields, its list’s policy and what could be checked on chain. Challenge one that breaks the policy and win its bounty.',
  )
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const wide = useMediaQuery(WIDE)
  const now = useNow(30_000)
  const { address } = useAccount()
  const account = address?.toLowerCase()

  /* ---------- What the address says ---------- */

  const list = params.get('list')?.toLowerCase() ?? undefined
  // Browse links here with the networks it shows.
  const chainParam = params.get('chain')
  const openKey = params.get('entry') ?? undefined
  const openChain = parseEntryKey(openKey)?.chainId
  const chains = useMemo(() => {
    const asked = parseChains(chainParam).filter((chainId) =>
      MAINNET_CHAIN_IDS.includes(chainId),
    )
    // A link to an entry on another network shows it, not "no longer open".
    return openChain && !asked.includes(openChain) ? [] : asked
  }, [chainParam, openChain])
  // Newest first: half of all challenges come within hours of the request
  // (dashboard/view.ts, buildBoard), so what closes soonest is what everybody
  // has already looked at. That order is one press away.
  const sort: ReviewSort =
    params.get('sort') === 'closing' ? 'closing' : 'newest'

  const change = useCallback(
    (next: Record<string, string | undefined>, options?: { push?: boolean }) =>
      setParams(
        (previous) => {
          const params = new URLSearchParams(previous)
          for (const [name, value] of Object.entries(next))
            if (value) params.set(name, value)
            else params.delete(name)
          return params
        },
        { replace: !options?.push, preventScrollReset: true },
      ),
    [setParams],
  )

  // The field answers at once; the address follows when the typing pauses.
  const [search, setSearch] = useState(params.get('q') ?? '')
  const query = useDeferredValue(search)
  useEffect(() => {
    const timer = setTimeout(() => {
      const q = search.trim() || undefined
      if ((params.get('q') ?? undefined) !== q) change({ q })
    }, 300)
    return () => clearTimeout(timer)
  }, [search, params, change])

  /* ---------- What there is to review ---------- */

  const open = useOpenEntries(MAINNET_CHAIN_IDS, true, OPEN_ENTRIES_FRESH_MS)
  const periods = useListPeriods(open.data?.lists)
  const logos = useListLogos(open.data?.lists)
  const newcomers = useNewSubmitters(open.data?.entries)
  // A queue without its deadlines would say nothing about what is urgent:
  // the periods come first, unless they cannot be read.
  const loading =
    open.isLoading || (!!open.data?.lists.length && periods.isLoading)

  const all = useMemo(
    () =>
      open.data && !loading
        ? reviewRows(
            open.data.entries.filter(
              ({ chainId }) => !chains.length || chains.includes(chainId),
            ),
            periods.data,
            now,
          )
        : [],
    [open.data, periods.data, loading, now, chains],
  )
  const lists = useMemo(
    () => countLists(all, open.data?.lists ?? []),
    [all, open.data],
  )
  const titles = useMemo(
    () =>
      new Map(
        (open.data?.lists ?? []).map(({ key, title, registry }) => [
          key,
          title ?? truncateMiddle(registry),
        ]),
      ),
    [open.data],
  )
  const undated = lists.filter(({ key }) => !periods.data?.has(key))

  const { marks, mark } = useChecked()
  const [hideChecked, setHideChecked] = useState(false)
  // Kept here, so the way back from an entry finds the queue as long as it was.
  const [shown, setShown] = useState(QUEUE_PAGE)
  const isChecked = useCallback(
    (row: ReviewRow) => row.entry.id in marks,
    [marks],
  )
  const isNewcomer = useCallback(
    (row: ReviewRow) => !!newcomers?.has(row.entry.requester ?? ''),
    [newcomers],
  )
  const isOwn = useCallback(
    (row: ReviewRow) => !!account && row.entry.requester === account,
    [account],
  )

  // The list's own rows, then what the search keeps, then the checked ones
  // taken out: the open entry stays, so marking it never pulls it away.
  const found = useMemo(
    () =>
      sortRows(
        all.filter(
          ({ entry }) =>
            (!list || listKey(entry.chainId, entry.registry) === list) &&
            matchesSearch(entry, query),
        ),
        sort,
      ),
    [all, list, query, sort],
  )
  const rows = useMemo(
    () =>
      hideChecked
        ? found.filter((row) => row.key === openKey || !isChecked(row))
        : found,
    [found, hideChecked, isChecked, openKey],
  )
  const checkedCount = useMemo(
    () => found.filter(isChecked).length,
    [found, isChecked],
  )

  /* ---------- The open entry ---------- */

  // Kept while it is on screen: a request challenged or carried out in the
  // meantime leaves the queue, not the reader's hands.
  const kept = useRef<ReviewRow>()
  const present = all.find((row) => row.key === openKey)
  if (present) kept.current = present
  const row =
    present ?? (kept.current?.key === openKey ? kept.current : undefined)
  const index = rows.findIndex(({ key }) => key === openKey)

  // Beside the queue there is always an entry open: the first, at the start
  // and whenever the reader changes what the queue holds.
  const first = rows[0]?.key
  useEffect(() => {
    // Only once the queue answers what is in the search field.
    if (wide && !openKey && first && query === search) change({ entry: first })
  }, [wide, openKey, first, query, search, change])

  const queueTop = useRef<HTMLDivElement>(null)
  const nameRef = useRef<HTMLHeadingElement>(null)
  // The entry starts at its top: the page goes back up to it, never down.
  const top = useCallback(() => {
    if (!wide) return window.scrollTo(0, 0)
    const start =
      (queueTop.current?.getBoundingClientRect().top ?? 0) +
      window.scrollY -
      appBarHeight() -
      16
    if (window.scrollY > start) window.scrollTo(0, start)
    return undefined
  }, [wide])
  const shownKey = useRef(openKey)
  useLayoutEffect(() => {
    if (shownKey.current === openKey) return
    shownKey.current = openKey
    if (openKey) top()
  }, [openKey, top])

  const show = useCallback(
    (key?: string) => key && change({ entry: key }),
    [change],
  )
  const step = useCallback(
    (by: 1 | -1) => show(rows[index < 0 ? 0 : index + by]?.key),
    [rows, index, show],
  )

  /* ---------- A narrow screen: the queue, or one entry ---------- */

  const alone = !wide && !!openKey
  // Where the reader was in the queue, for when they come back to it.
  const place = useRef(0)
  // Opened from the queue: Back is the way back to it.
  const opened = useRef(false)
  const leave = useCallback(() => {
    if (opened.current) navigate(-1)
    else change({ entry: undefined })
  }, [navigate, change])
  const wasAlone = useRef(alone)
  useLayoutEffect(() => {
    if (wasAlone.current === alone) return
    wasAlone.current = alone
    if (alone) nameRef.current?.focus({ preventScroll: true })
    else if (!wide) {
      opened.current = false
      window.scrollTo(0, place.current)
    }
  }, [alone, wide])
  const onOpen = useCallback(() => {
    if (wide) return
    place.current = window.scrollY
    opened.current = true
  }, [wide])

  /* ---------- Marks, and one key per action ---------- */

  const check = useCallback(() => {
    if (!row) return
    const was = isChecked(row)
    mark(row.entry.id, !was)
    if (was) return
    const next = nextUnchecked(rows, row.key, isChecked)
    if (next) show(next.key)
    else if (!wide) leave()
  }, [row, rows, isChecked, mark, show, wide, leave])

  const searchRef = useRef<HTMLInputElement>(null)
  const policyLink = () =>
    document.querySelector<HTMLAnchorElement>('[data-review-policy] a')?.click()
  const shortcutList: Shortcut[] = [
    { keys: ['j'], label: 'Next entry', run: () => step(1) },
    { keys: ['k'], label: 'Previous entry', run: () => step(-1) },
    { keys: ['e'], label: 'Mark as checked, and go on', run: check },
    {
      keys: ['c'],
      label: 'Challenge it on its page',
      run: () => {
        if (present) navigate(`${present.entry.href}?action=challenge`)
      },
    },
    { keys: ['p'], label: 'Read the listing policy', run: policyLink },
    {
      keys: ['o'],
      label: 'Open the entry’s page',
      run: () => row && navigate(row.entry.href),
    },
    {
      keys: ['/'],
      label: 'Search',
      run: () => searchRef.current?.focus(),
    },
  ]
  const attachment = !!getAllowedAttachmentUrl(params.get('attachment'))
  // Under an open file the entry is out of sight: no key acts on it.
  const shortcuts = useShortcuts(shortcutList, !attachment)

  /* ---------- The page ---------- */

  const bounties = bountiesByChain(all)
    .map(
      ([chainId, amount]) =>
        `${formatCoin(amount, chainId)}${open.data?.capped ? '+' : ''}`,
    )
    .join(' and ')
  const count = `${integer.format(all.length)}${open.data?.capped ? '+' : ''}`
  const chosen = lists.find(({ key }) => key === list)
  const hrefOf = useCallback(
    (key: string) => {
      const next = new URLSearchParams(params)
      next.set('entry', key)
      return `/review?${next.toString()}`
    },
    [params],
  )
  const reset = () => {
    setSearch('')
    setHideChecked(false)
    change({
      q: undefined,
      list: undefined,
      entry: undefined,
      chain: undefined,
    })
  }

  useAttachmentPlace(attachment)

  const failed = open.isError && !open.data
  const nothing = !loading && !failed && all.length === 0
  const target = parseEntryKey(openKey)

  return (
    <>
      {attachment && <AttachmentDisplay />}
      <Page hidden={attachment}>
        {!alone && (
          <Head>
            <Title>Review</Title>
            {loading ? (
              <SkeletonBlock
                $height="16px"
                $width="min(520px, 90vw)"
                style={{ marginTop: 10 }}
              />
            ) : nothing || failed ? null : (
              <Lede>
                <b>{count}</b>{' '}
                {undated.length > 0
                  ? // Without a period nobody can say these are still open.
                    all.length === 1
                    ? 'request has not been challenged'
                    : 'requests have not been challenged'
                  : all.length === 1
                    ? 'request is open to challenge'
                    : 'requests are open to challenge'}
                {chains.length > 0 && ` on ${chainNames(chains)}`}
                {bounties && (
                  <>
                    , with <b>{bounties}</b> in bounties
                  </>
                )}
                . Find one that breaks its list’s policy, and its bounty is
                yours if you win the case.{' '}
                <Link to="/guide#challenging">How challenging works</Link>
                {chains.length > 0 && (
                  <>
                    {' · '}
                    <Link to="/review">Show every network</Link>
                  </>
                )}
              </Lede>
            )}
          </Head>
        )}

        {failed ? (
          <Surface $padding="none" role="alert">
            <EmptyState
              icon="dispute"
              title="The open requests did not load"
              titleAs="h2"
              action={
                <Button
                  type="button"
                  $variant="secondary"
                  $size="sm"
                  onClick={() => void open.refetch()}
                >
                  Try again
                </Button>
              }
            >
              The indexer did not answer. Each list’s own page may still show
              its requests.
            </EmptyState>
          </Surface>
        ) : nothing ? (
          <Surface $padding="none">
            <EmptyState
              icon="check"
              title={
                chains.length > 0
                  ? `Nothing to review on ${chainNames(chains)} right now`
                  : 'Nothing to review right now'
              }
              titleAs="h2"
              action={
                <ButtonLink
                  to={chains.length > 0 ? '/review' : '/browse'}
                  $variant="secondary"
                  $size="sm"
                >
                  {chains.length > 0 ? 'Show every network' : 'Explore lists'}
                </ButtonLink>
              }
            >
              No request is in its challenge period. New ones show up here as
              soon as they are submitted.
            </EmptyState>
          </Surface>
        ) : (
          <>
            {!alone && lists.length > 1 && (
              <Chips
                label="Show one list's requests"
                lists={lists.map(({ key, count }) => ({
                  key,
                  count,
                  title: titles.get(key) ?? '',
                  logo: logos?.[key],
                }))}
                total={all.length}
                capped={open.data?.capped}
                value={chosen?.key}
                onChange={(key) => change({ list: key, entry: undefined })}
              />
            )}
            <Columns ref={queueTop}>
              {/* Kept while an entry stands in its place, with its search
                  and its scroll. */}
              <div
                hidden={alone}
                style={{ minWidth: 0, display: alone ? 'none' : 'contents' }}
              >
                <Queue
                  rows={rows}
                  loading={loading}
                  hrefOf={hrefOf}
                  titles={titles}
                  logos={logos}
                  single={!!chosen || lists.length === 1}
                  current={openKey}
                  isChecked={isChecked}
                  isOwn={isOwn}
                  isNewcomer={isNewcomer}
                  wide={wide}
                  now={now}
                  search={search}
                  onSearch={(value) => {
                    setSearch(value)
                    if (wide) change({ entry: undefined })
                  }}
                  searchRef={searchRef}
                  sort={sort}
                  onSort={(next) =>
                    change({
                      sort: next === 'closing' ? next : undefined,
                      entry: undefined,
                    })
                  }
                  checkedCount={checkedCount}
                  hideChecked={hideChecked}
                  onHideChecked={setHideChecked}
                  shown={shown}
                  onShowMore={() => setShown((count) => count + QUEUE_PAGE)}
                  onOpen={onOpen}
                  onStep={step}
                  empty={
                    <>
                      {found.length > 0
                        ? 'You have checked every one of these.'
                        : 'No open request matches.'}
                      <Button
                        type="button"
                        $variant="secondary"
                        $size="sm"
                        onClick={reset}
                      >
                        Show all {count}
                      </Button>
                    </>
                  }
                />
              </div>
              {(wide || alone) &&
                (row ? (
                  <PageChainProvider value={row.entry.chainId}>
                    <Detail
                      row={row}
                      title={
                        titles.get(
                          listKey(row.entry.chainId, row.entry.registry),
                        ) ?? 'List'
                      }
                      logo={
                        logos?.[listKey(row.entry.chainId, row.entry.registry)]
                      }
                      index={index}
                      total={rows.length}
                      gone={!present && !loading}
                      checked={isChecked(row)}
                      own={isOwn(row)}
                      onPrevious={index > 0 ? () => step(-1) : undefined}
                      onNext={
                        index < rows.length - 1 && rows.length > 0
                          ? () => step(1)
                          : undefined
                      }
                      onCheck={check}
                      onBack={alone ? leave : undefined}
                      keyHints={wide && shortcuts.on}
                      onShortcuts={wide ? shortcuts.show : undefined}
                      nameRef={nameRef}
                    />
                  </PageChainProvider>
                ) : loading || (!openKey && rows.length > 0) ? (
                  <DetailSkeleton />
                ) : openKey ? (
                  <Surface $padding="none">
                    <EmptyState
                      icon="challenge"
                      title="This request is no longer open"
                      titleAs="h2"
                      action={
                        <Choices>
                          {target && (
                            <ButtonLink
                              to={`/tcr/${openKey}`}
                              $variant="secondary"
                              $size="sm"
                            >
                              See the entry’s page
                            </ButtonLink>
                          )}
                          <Button
                            type="button"
                            $variant="secondary"
                            $size="sm"
                            onClick={() => change({ entry: undefined })}
                          >
                            {wide ? 'Start from the first' : 'All requests'}
                          </Button>
                        </Choices>
                      }
                    >
                      {target
                        ? 'It was challenged, or its challenge period ended.'
                        : 'This link does not name an entry.'}
                    </EmptyState>
                  </Surface>
                ) : null)}
            </Columns>
            {!alone && (
              <Foot>
                {undated.length > 0 &&
                  !loading &&
                  !periods.isPlaceholderData && (
                    <Small $muted role="status">
                      {undated.map(({ key }) => titles.get(key)).join(', ')}:
                      the challenge period did not load, so these show no
                      deadline. Trying again.
                    </Small>
                  )}
                {open.data?.capped && (
                  <Small $muted>
                    The first {integer.format(OPEN_ENTRIES_LIMIT)} open requests
                    are shown.
                  </Small>
                )}
                <Quiet to="/browse?trust=all&kind=permanent">
                  Stake lists stay open to challenge at any time
                  <CurateIcon name="arrow" size={12} />
                </Quiet>
              </Foot>
            )}
          </>
        )}
        <VisuallyHidden role="status">
          {wide && row && index >= 0
            ? `${row.entry.line?.name?.text ?? 'Entry'}, ${index + 1} of ${rows.length}`
            : ''}
        </VisuallyHidden>
        {shortcuts.dialog}
      </Page>
    </>
  )
}

export default Review
