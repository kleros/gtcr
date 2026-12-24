import React, { useEffect, useId, useMemo, useState } from 'react'
import styled from 'styled-components'
import { Link } from 'react-router-dom'
import { useAccount } from 'wagmi'
import {
  EntryPicture,
  EntryRowLink,
  EntryRows,
  EntryWords,
  RowSkeleton,
  RowTag,
} from 'components/curate/entry-line'
import { CurateIcon } from 'components/curate/icons'
import { TimeRing } from 'components/curate/entry-status'
import { ListChips } from 'components/curate/list-chips'
import {
  Mono,
  SkeletonBlock,
  Small,
  StatusDot,
  Surface,
  VisuallyHidden,
} from 'components/curate/primitives'
import Tooltip from 'components/ui/Tooltip'
import { useOpenEntries, type OpenEntry } from 'pages/review/data'
import { formatAbsolute, formatDuration } from 'utils/time'
import {
  formatCoin,
  formatInt,
  moreStyles,
  type HappeningFigures,
  type OpenListChip,
} from './board-rows'
import { openMoney } from './figures'
import type { UsdPrice } from './prices'
import {
  REWARDS_ASK,
  REWARDS_PAGE,
  formatPnk,
  monthName,
  type RewardsTotals,
} from './rewards'
import {
  formatAgoLong,
  groupOpen,
  isOwnCase,
  ownCasesFirst,
  type DashboardCard,
} from './view'

/*
 * What is happening on the lists: on the left the requests anyone can still
 * challenge, newest first; on the right the cases in court and the
 * court's latest rulings. Every row opens with the entry's own name.
 *
 * The queue is a way in, not the whole of it: it shows the first rows of a
 * list or of every list, and the review page (pages/review) works through
 * all of them. Each side takes the height its rows need, and the counts are
 * chosen so the two end near each other at any width that has two columns.
 *
 * With nothing open the queue is not drawn and the court takes the width: a
 * box that says "nothing" is not worth half the page. A read that failed is
 * said, and never looks like nothing.
 */

/** Rows shown before "Review all". */
const QUEUE_ROWS = 8
/** Cases in court shown before "more in court". */
const COURT_ROWS = 4
/** Rulings under a full list of cases, and with none. */
const RULINGS_MIN = 4
const RULINGS_ALONE = 8
/** How many more each "Show more rulings" adds. */
export const RULINGS_STEP = 8

/** Rulings the board first shows beside `live` cases in court. */
export const firstRulings = (live: number) =>
  live === 0 ? RULINGS_ALONE : RULINGS_MIN + Math.max(0, COURT_ROWS - live)

/* ---------- Layout ---------- */

const Columns = styled.section<{ $single: boolean }>`
  display: grid;
  grid-template-columns: ${({ $single }) =>
    $single ? 'minmax(0, 1fr)' : 'minmax(0, 7fr) minmax(0, 5fr)'};
  gap: 20px;
  margin-top: 32px;

  /* A side opened to more rows grows alone. */
  &:has([data-grown]) {
    align-items: start;
  }

  @media (max-width: 980px) {
    grid-template-columns: minmax(0, 1fr);
  }
`

const Panel = styled(Surface)`
  display: flex;
  flex-direction: column;
  min-width: 0;
  overflow: hidden;
`

const Head = styled.div`
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 2px 10px;
  padding: 16px 16px 12px;

  > :last-child:not(:first-child) {
    margin-left: auto;
  }

  @media (max-width: 720px) {
    padding: 14px 14px 10px;
  }
`

/* What the open requests are worth to whoever finds a mistake in them. */
const Prize = styled.span`
  display: inline-flex;
  align-items: baseline;
  gap: 6px;
  border-radius: 3px;
  color: var(--color-muted);
  font-size: 13px;
  line-height: 20px;
  white-space: nowrap;

  &[tabindex] {
    cursor: help;
  }

  > strong {
    color: var(--color-text);
    font-family: var(--font-figure);
    font-size: 18px;
    line-height: 26px;
    font-weight: 500;
    font-variant-numeric: tabular-nums;
    letter-spacing: -0.02em;
  }

  &:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 3px;
  }
`

/* A phone gives the money a line of its own under the title. */
const QueueHead = styled(Head)`
  @media (max-width: 560px) {
    > [data-prize] {
      flex: 1 0 100%;
      margin-left: 0;
    }

    &:has(> [data-prize]) > [data-order] {
      margin-left: auto;
    }
  }
`

const Title = styled.h2`
  margin: 0;
  color: var(--color-text);
  font-family: var(--font-display);
  font-size: 20px;
  line-height: 26px;
  font-weight: 500;
  letter-spacing: -0.02em;
`

const SubTitle = styled(Title).attrs({ as: 'h3' })`
  font-family: inherit;
  font-size: 14px;
  line-height: 20px;
  letter-spacing: 0;
`

const Total = styled.span`
  color: var(--color-muted);
  font-family: var(--font-figure);
  font-size: 16px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
`

/*
 * The two panels are as tall as the taller one, and the other's rows share
 * the few pixels between them, so both end on one line with no gap inside.
 */
const Rows = styled(EntryRows)`
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  border-top: 1px solid var(--glass-border);

  > li {
    display: grid;
    flex: 1 1 auto;
    max-height: 72px;
  }

  /* A phone is read one row after another: fewer before what follows. */
  @media (max-width: 720px) {
    &[data-queue] > li:nth-child(n + 7) {
      display: none;
    }
  }
`

const Foot = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 16px;
  min-height: 48px;
  margin-top: auto;
  padding: 8px 16px;
  border-top: 1px solid var(--glass-border);

  > :last-child:not(:first-child) {
    margin-left: auto;
  }
`

const FootLink = styled(Link)`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 32px;
  color: var(--color-primary);
  font-size: 14px;
  line-height: 20px;
  font-weight: 500;
  text-decoration: none;

  &:hover {
    text-decoration: underline;
  }

  &:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 2px;
    border-radius: 4px;
  }
`

const FootButton = styled.button`
  ${moreStyles}
  align-self: center;
  min-height: 32px;
`

const Note = styled.p`
  margin: 0;
  padding: 22px 16px;
  border-top: 1px solid var(--glass-border);
  color: var(--color-muted);
  font-size: 14px;
  line-height: 20px;
`

/* A row's columns on the right: figures on one line, or two under each other. */
const Side = styled.span`
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  color: var(--color-muted);
  font-size: 13px;
  line-height: 18px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;

  > strong {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--color-text);
    font-size: 13px;
    line-height: 20px;
    font-weight: 500;
  }
`

const SkeletonRows = ({ count }: { count: number }) => (
  <Rows aria-hidden>
    {Array.from({ length: count }, (_, index) => (
      <li key={index} style={{ padding: '12px 16px' }}>
        <SkeletonBlock $height="36px" />
      </li>
    ))}
  </Rows>
)

/** Lists named before the rest are left to the review page. */
const NAMED = 5

const Chips = styled(ListChips)`
  padding: 0 16px 14px;

  @media (max-width: 720px) {
    padding: 2px 32px 12px 14px;
  }
`

/* ---------- Rows ---------- */

const QueueColumns = styled.span`
  display: grid;
  grid-template-columns: 96px 84px;
  gap: 12px;
  text-align: right;
  color: var(--color-text);
  font-size: 13px;
  line-height: 18px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;

  > :last-child {
    color: var(--color-muted);
    font-weight: 400;
  }

  svg {
    margin-right: 6px;
    vertical-align: -1px;
  }

  /* A phone sets the two under each other. */
  @media (max-width: 720px) {
    grid-template-columns: auto;
    gap: 0;

    > :last-child {
      font-size: 12px;
    }
  }
`

const ColumnHeads = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) 96px 84px;
  gap: 12px;
  padding: 0 16px 8px;
  color: var(--color-faint);
  font-size: 12px;
  line-height: 16px;
  text-align: right;

  > :first-child {
    text-align: left;
  }

  @media (max-width: 720px) {
    display: none;
  }
`

/** A row's list, keyed as its chip is. */
const listOf = (card: DashboardCard) =>
  `${card.chainId}:${card.registryAddress}`

const QueueRow = ({
  card,
  alike,
  now,
  showList,
  reviewHref,
}: {
  card: DashboardCard
  /** Open requests with this name, this one included. */
  alike: number
  now: number
  showList: boolean
  reviewHref: string
}) => {
  const removal = card.request === 'removal'
  // Several under one name open side by side on the review page.
  const together = `${reviewHref}?${new URLSearchParams({
    list: listOf(card),
    q: card.entry?.name?.text ?? '',
  }).toString()}`
  return (
    <EntryRowLink to={alike > 1 ? together : card.href}>
      <EntryPicture
        entry={card.entry}
        logo={card.logo}
        seed={card.registryAddress}
      />
      <EntryWords
        entry={card.entry}
        list={showList ? card.registry : undefined}
        tag={
          <>
            {removal && <RowTag>Removal</RowTag>}
            {alike > 1 && <RowTag>{formatInt(alike)} entries</RowTag>}
          </>
        }
      />
      <QueueColumns>
        <span>
          {card.deposit !== undefined && (
            <>
              <VisuallyHidden>Bounty </VisuallyHidden>
              {formatCoin(card.deposit, card.chainId)}
            </>
          )}
        </span>
        <span
          title={
            card.windowEnd === undefined
              ? card.when
              : `Submitted ${formatAbsolute(card.at)}, open to challenge for ${formatDuration(Math.max(0, card.windowEnd - now))} more`
          }
        >
          {card.windowEnd !== undefined &&
            card.windowStart !== undefined &&
            card.windowEnd > card.windowStart && (
              <TimeRing
                tone="window"
                left={Math.min(
                  1,
                  Math.max(0, card.windowEnd - now) /
                    (card.windowEnd - card.windowStart),
                )}
              />
            )}
          {formatAgoLong(card.at, now)}
        </span>
      </QueueColumns>
    </EntryRowLink>
  )
}

/** A row of the queue from the full read of open requests (pages/review). */
export const openEntryCard = (
  entry: OpenEntry,
  list: OpenListChip,
  period: number,
): DashboardCard => ({
  id: entry.id,
  logo: list.logo,
  href: entry.href,
  registry: list.title,
  registryAddress: entry.registry,
  entry: entry.line,
  chainId: entry.chainId,
  actor: entry.requester,
  when: '',
  at: entry.submittedAt,
  detail: '',
  tone: 'window',
  request: entry.removal ? 'removal' : 'submission',
  deposit: entry.deposit,
  windowStart: entry.submittedAt,
  windowEnd: entry.submittedAt + period,
})

const Queue = ({
  open,
  lists,
  figures,
  prices,
  pricesSettled,
  periods,
  checking,
  now,
  unloaded,
  reviewHref,
}: {
  open: DashboardCard[]
  lists: OpenListChip[]
  figures?: HappeningFigures
  prices?: Record<string, UsdPrice>
  pricesSettled: boolean
  periods: Record<number, Record<string, number>>
  checking: boolean
  now: number
  unloaded?: string
  reviewHref: string
}) => {
  const titleId = useId()
  const [key, setKey] = useState<string>()
  const chips = lists.length > 1 ? lists.slice(0, NAMED) : []
  // A list whose last request closed while it was picked shows every list.
  const chosen = chips.find((list) => list.key === key)
  useEffect(() => {
    if (key !== undefined && !chosen) setKey(undefined)
  }, [key, chosen])

  const known = !!figures?.windowsKnown
  const plus = figures?.unchallengedCapped ? '+' : ''
  const total = figures
    ? Math.max(known ? figures.inWindow : figures.unchallenged, open.length)
    : 0

  /*
   * The load carries each chain's newest requests. A list whose own are
   * older than those is read in full when it is picked.
   */
  const loaded = chosen
    ? open.filter((card) => listOf(card) === chosen.key)
    : open
  const short =
    !!chosen && loaded.length < Math.min(QUEUE_ROWS, chosen.count) && known
  const chainIds = useMemo(
    () => [...new Set(lists.map((list) => Number(list.key.split(':')[0])))],
    [lists],
  )
  const all = useOpenEntries(chainIds, short)
  const cards = useMemo(() => {
    if (!short || !chosen || !all.data) return loaded
    const [chain, registry] = chosen.key.split(':')
    const period = periods[Number(chain)]?.[registry]
    if (period === undefined) return loaded
    return all.data.entries
      .filter(
        (entry) =>
          entry.registry === registry &&
          entry.chainId === Number(chain) &&
          entry.submittedAt + period >= now,
      )
      .map((entry) => openEntryCard(entry, chosen, period))
      .sort((a, b) => b.at - a.at)
  }, [short, chosen, all.data, loaded, periods, now])
  const pending = short && all.isLoading
  const groups = useMemo(() => groupOpen(cards), [cards])
  const shown = groups.slice(0, QUEUE_ROWS)
  const drawn = shown.reduce((sum, group) => sum + group.count, 0)
  const count = chosen?.count ?? total

  // The picked list's money with its rows, every list's with every row.
  const deposits =
    chosen?.deposits !== undefined
      ? { [Number(chosen.key.split(':')[0])]: chosen.deposits }
      : figures?.inWindowDeposits
  const prize =
    known && pricesSettled && deposits ? openMoney(deposits, prices) : undefined

  return (
    <Panel as="section" $padding="none" aria-labelledby={titleId}>
      <QueueHead>
        <Title id={titleId}>
          {known || !figures ? 'Open to challenge' : 'Unchallenged requests'}
        </Title>
        {/* With several lists the "All" chip below says the total. */}
        {figures && chips.length === 0 && !(unloaded && total === 0) && (
          <Total>
            {formatInt(total)}
            {plus}
          </Total>
        )}
        <Small $muted data-order="" role={checking ? 'status' : undefined}>
          {checking
            ? 'Checking challenge periods…'
            : unloaded
              ? `${unloaded} requests did not load`
              : 'Newest first'}
        </Small>
        {prize ? (
          <span data-prize="">
            <Tooltip
              quiet
              title={`The deposits behind these entries: ${prize.tip}. A challenge that wins takes its entry’s.`}
            >
              <Prize tabIndex={0}>
                <strong>
                  {prize.exact}
                  {plus}
                </strong>
                up for grabs
              </Prize>
            </Tooltip>
          </span>
        ) : (
          known &&
          !pricesSettled &&
          total > 0 && (
            <span data-prize="">
              <SkeletonBlock $height="26px" $width="152px" />
            </span>
          )
        )}
      </QueueHead>
      {chips.length > 0 && (
        <Chips
          label="Show one list's requests"
          lists={chips}
          total={total}
          capped={!!plus}
          value={chosen?.key}
          onChange={setKey}
        />
      )}
      {!figures || pending ? (
        <SkeletonRows count={QUEUE_ROWS} />
      ) : shown.length === 0 ? (
        <Note>
          {unloaded
            ? `${unloaded} requests did not load.`
            : all.isError && short
              ? 'These requests did not load. The list’s own page has them.'
              : 'No request can be challenged right now.'}
        </Note>
      ) : (
        <>
          <ColumnHeads aria-hidden>
            <span>Entry</span>
            <span>Bounty</span>
            <span>Submitted</span>
          </ColumnHeads>
          <Rows
            data-queue=""
            aria-label={
              known
                ? 'Requests open to challenge, newest first'
                : 'Requests nobody has challenged, newest first'
            }
          >
            {shown.map(({ card, count: alike }) => (
              <li key={card.id}>
                <QueueRow
                  card={card}
                  alike={alike}
                  now={now}
                  showList={!chosen}
                  reviewHref={reviewHref}
                />
              </li>
            ))}
          </Rows>
        </>
      )}
      {figures && shown.length > 0 && (
        <Foot>
          <FootLink
            to={
              chosen
                ? `${reviewHref}?list=${encodeURIComponent(chosen.key)}`
                : reviewHref
            }
          >
            {count > drawn ? 'Review all' : 'Review them'}
            <CurateIcon name="arrow" size={13} />
          </FootLink>
          {chosen ? (
            <FootLink
              to={chosen.href}
              style={{ color: 'var(--color-muted)', fontWeight: 400 }}
            >
              See them on the list
            </FootLink>
          ) : (
            known &&
            figures.pastWindow > 0 && (
              <Small $muted>
                {formatInt(figures.pastWindow)}
                {plus} more passed unchallenged, waiting to be executed
              </Small>
            )
          )}
        </Foot>
      )}
    </Panel>
  )
}

/* ---------- Court ---------- */

export interface RulingsView {
  /** The rulings shown, newest first. */
  cards: DashboardCard[]
  /** Rows whose entry is still being read. */
  pending: Set<string>
  /** Every ruling a row can show. */
  total: number
  /** The ledger stopped at its limit. */
  capped: boolean
  /** Some chain's ledger did not load. */
  partial: boolean
  onMore?: () => void
  onFewer?: () => void
}

const Won = styled.span`
  color: var(--color-muted);
`

const Court = ({
  live,
  rulings,
  figures,
  now,
  unloaded,
}: {
  live: DashboardCard[]
  rulings: RulingsView
  figures?: HappeningFigures
  now: number
  unloaded?: string
}) => {
  const titleId = useId()
  const [expanded, setExpanded] = useState(false)
  // A connected wallet's own cases come first, and say so.
  const { address, isConnected } = useAccount()
  const account = isConnected ? address : undefined
  const cases = useMemo(() => ownCasesFirst(live, account), [live, account])
  const shown = expanded ? cases : cases.slice(0, COURT_ROWS)
  const plus = rulings.total > 0 && (rulings.capped || rulings.partial)
  const grown = expanded || !!rulings.onFewer

  return (
    <Panel
      as="section"
      $padding="none"
      aria-labelledby={titleId}
      data-grown={grown ? '' : undefined}
    >
      <Head>
        <Title id={titleId}>In court</Title>
        {figures && !(unloaded && live.length === 0) && (
          <Total>
            {formatInt(Math.max(figures.inCourt, live.length))}
            {figures.inCourtCapped && '+'}
          </Total>
        )}
        <Small $muted>Kleros jurors decide</Small>
      </Head>
      {!figures ? (
        <SkeletonRows count={QUEUE_ROWS} />
      ) : (
        <>
          {cases.length === 0 ? (
            <Note>
              {unloaded
                ? `${unloaded} disputes did not load.`
                : 'No case is open right now.'}
            </Note>
          ) : (
            <Rows aria-label="Cases in court, newest first">
              {shown.map((card) => (
                <li key={card.id}>
                  <EntryRowLink to={card.href}>
                    <EntryPicture
                      entry={card.entry}
                      logo={card.logo}
                      seed={card.registryAddress}
                    />
                    <EntryWords
                      entry={card.entry}
                      list={card.registry}
                      tag={
                        isOwnCase(card, account) && (
                          <RowTag data-tone="primary">Your case</RowTag>
                        )
                      }
                    />
                    <Side>
                      <strong>
                        <StatusDot $tone="contested" aria-hidden />
                        {card.detailId ? (
                          <>
                            Case <Mono>{card.detailId}</Mono>
                          </>
                        ) : (
                          'Challenged'
                        )}
                      </strong>
                      <time
                        dateTime={new Date(card.at * 1000).toISOString()}
                        title={`Challenged ${formatAbsolute(card.at)}`}
                      >
                        {formatAgoLong(card.at, now)}
                      </time>
                    </Side>
                  </EntryRowLink>
                </li>
              ))}
            </Rows>
          )}
          {cases.length > COURT_ROWS && (
            <Foot>
              <FootButton
                type="button"
                aria-expanded={expanded}
                onClick={() => setExpanded((open) => !open)}
              >
                {expanded
                  ? 'Show fewer'
                  : `${formatInt(cases.length - COURT_ROWS)} more in court`}
              </FootButton>
            </Foot>
          )}

          <Head style={{ borderTop: '1px solid var(--glass-border)' }}>
            <SubTitle>Latest rulings</SubTitle>
            <Small $muted>
              {rulings.partial && rulings.total === 0
                ? 'Did not load'
                : `${formatInt(rulings.total)}${plus ? '+' : ''} so far`}
            </Small>
          </Head>
          {rulings.cards.length === 0 ? (
            <Note>
              {rulings.partial
                ? 'The rulings did not load.'
                : 'No dispute has been ruled on yet.'}
            </Note>
          ) : (
            <Rows aria-label="Rulings, newest first">
              {rulings.cards.map((card) => (
                <li key={card.id}>
                  <EntryRowLink to={card.href}>
                    <EntryPicture
                      entry={card.entry}
                      logo={card.logo}
                      seed={card.registryAddress}
                    />
                    {rulings.pending.has(card.id) ? (
                      <RowSkeleton aria-hidden />
                    ) : (
                      <EntryWords entry={card.entry} list={card.registry} />
                    )}
                    <Side>
                      <strong>
                        <StatusDot $tone={card.tone} aria-hidden />
                        {card.detail}
                      </strong>
                      <span>
                        {card.bounty && (
                          <Won title="Won by the challenger, on top of their own deposit back">
                            {card.bounty}
                            <VisuallyHidden> bounty won</VisuallyHidden>
                            {' · '}
                          </Won>
                        )}
                        <time
                          dateTime={new Date(card.at * 1000).toISOString()}
                          title={formatAbsolute(card.at)}
                        >
                          {formatAgoLong(card.at, now)}
                        </time>
                      </span>
                    </Side>
                  </EntryRowLink>
                </li>
              ))}
            </Rows>
          )}
          {(rulings.onMore || rulings.onFewer) && (
            <Foot>
              {rulings.onMore && (
                <FootButton type="button" onClick={rulings.onMore}>
                  Show more rulings
                </FootButton>
              )}
              {rulings.onFewer && (
                <FootButton type="button" onClick={rulings.onFewer}>
                  Show fewer
                </FootButton>
              )}
              <Small $muted role="status">
                {formatInt(rulings.cards.length)} of {formatInt(rulings.total)}
                {plus && '+'}
              </Small>
            </Foot>
          )}
        </>
      )}
    </Panel>
  )
}

/* ---------- Under the board ---------- */

const Asides = styled.div`
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 4px 24px;
  margin-top: 14px;
  padding: 0 4px;
  color: var(--color-muted);
  font-size: 13px;
  line-height: 24px;

  a {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: inherit;
    text-decoration: none;
  }

  a:hover {
    color: var(--color-text);
  }

  a:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 2px;
    border-radius: 4px;
  }

  > span {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 0 20px;
  }
`

const rewardsTip = (rewards: RewardsTotals) =>
  `Paid each month for accepted entries and removals on Kleros’s own lists, ${monthName(rewards.from)} to ${monthName(rewards.through)}.`

export const LiveBoard = ({
  open,
  openLists,
  live,
  rulings,
  figures,
  prices,
  pricesSettled,
  periods,
  checking,
  now,
  stakeHref,
  rewards,
  unloaded,
  reviewHref,
}: {
  /** Requests nobody has challenged, newest first. */
  open: DashboardCard[]
  /** The lists holding them, most first. */
  openLists: OpenListChip[]
  /** The cases in court. */
  live: DashboardCard[]
  rulings: RulingsView
  /** Undefined while the load runs. */
  figures?: HappeningFigures
  prices?: Record<string, UsdPrice>
  /** False while the first price read is held for. */
  pricesSettled: boolean
  /** Each list's challenge period, per chain and lowercase address. */
  periods?: Record<number, Record<string, number>>
  /** The challenge periods are being read again. */
  checking: boolean
  now: number
  /** Browse's Stake lists in scope, when there are any. */
  stakeHref?: string
  rewards?: RewardsTotals
  /** Chains whose indexer did not answer ("Gnosis and Ethereum"). */
  unloaded?: string
  reviewHref: string
}) => {
  const nothingOpen =
    !!figures &&
    !unloaded &&
    open.length === 0 &&
    (figures.windowsKnown ? figures.inWindow : figures.unchallenged) === 0
  return (
    <>
      <Columns $single={nothingOpen} aria-label="Happening now">
        {!nothingOpen && (
          <Queue
            open={open}
            lists={openLists}
            figures={figures}
            prices={prices}
            pricesSettled={pricesSettled}
            periods={periods ?? {}}
            checking={checking}
            now={now}
            unloaded={unloaded}
            reviewHref={reviewHref}
          />
        )}
        <Court
          live={live}
          rulings={rulings}
          figures={figures}
          now={now}
          unloaded={unloaded}
        />
      </Columns>
      {figures && (stakeHref || rewards) && (
        <Asides>
          {stakeHref && (
            <Link to={stakeHref}>
              Stake lists stay open to challenge at any time
              <CurateIcon name="arrow" size={12} />
            </Link>
          )}
          {rewards && (
            <span>
              <Tooltip title={rewardsTip(rewards)}>
                <a
                  href={REWARDS_PAGE}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {formatPnk(rewards.total)} PNK paid in rewards to{' '}
                  {formatInt(rewards.curators)} curators
                  <CurateIcon name="external" size={12} />
                </a>
              </Tooltip>
              <a href={REWARDS_ASK} target="_blank" rel="noopener noreferrer">
                Rewards on your list? Ask Kleros
                <CurateIcon name="external" size={12} />
              </a>
            </span>
          )}
        </Asides>
      )}
    </>
  )
}
