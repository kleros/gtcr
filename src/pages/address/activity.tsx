import React from 'react'
import styled from 'styled-components'
import { Link, useNavigate } from 'react-router-dom'
import ChainLogo from 'components/chain-logo'
import { ListChips } from 'components/curate/list-chips'
import NetworkLogo, { NetworkName } from 'components/network-logo'
import {
  EntryPicture,
  EntryRowLink,
  EntryRows,
  EntryWords,
  RowSkeleton,
} from 'components/curate/entry-line'
import { EntryStatus } from 'components/curate/entry-status'
import {
  Button,
  EmptyState,
  SelectMenu,
  SkeletonBlock,
  Small,
  Surface,
  Table,
  truncateMiddle,
  VisuallyHidden,
} from 'components/curate/primitives'
import {
  TOOLBAR_NARROW,
  Toolbar,
  ToolbarSearch,
} from 'components/curate/toolbar'
import { VerifiedBadge } from 'components/curate/verified-badge'
import { Pagination } from 'components/ui'
import { useMediaQuery } from 'pages/guide/hooks'
import type { EntryLine } from 'utils/entry-name'
import { chainName, entryKey, type ProfileActivity } from './data'
import { When } from './parts'
import {
  actionStatus,
  formatInt,
  otherParty,
  registryHref,
  type ActionKind,
  type ListOption,
  type StatusFilter,
  type StatusOption,
} from './view'

/*
 * What the address did, every action of it: the entry first, since that is
 * what a reader looks for, then the address it is about, its list, what came
 * of the action and when it was taken. The status says what the action was
 * ("Accepted", "Removal requested", "Challenge won"), so no row needs a mark
 * that nineteen others repeat.
 *
 * A row opens its entry wherever it is pressed; the list and the other side
 * of a dispute keep links of their own. On a phone a row is one link: its
 * entry, its list and what came of it.
 */

/* ---------- The table ---------- */

const Grid = styled(Table)`
  min-width: 0;
  table-layout: fixed;

  /* What is left is the status, whose second line holds a case and the
     other side of it. */
  col[data-col='entry'] {
    width: 28.5%;
  }

  col[data-col='address'] {
    width: 19%;
  }

  col[data-col='list'] {
    width: 20%;
  }

  col[data-col='when'] {
    width: 10%;
  }

  tbody td {
    height: 54px;
    padding-block: 7px;
    font-size: 14px;
    line-height: 20px;
  }

  th:last-child,
  td:last-child {
    text-align: right;
  }

  td:last-child {
    color: var(--color-muted);
    font-size: 13px;
    white-space: nowrap;
  }

  /* No row has an address to show: the names take its room. */
  &[data-plain] col[data-col='entry'] {
    width: 45%;
  }

  /* Narrower, the address goes under the name (EntryName). */
  @media (max-width: 1080px) {
    [data-col='address'] {
      display: none;
    }

    col[data-col='entry'],
    &[data-plain] col[data-col='entry'] {
      width: 34%;
    }

    col[data-col='list'] {
      width: 21%;
    }

    /* "3h 32m ago", whole at any width. */
    col[data-col='when'] {
      width: 118px;
    }
  }
`

/* Where the countdown no longer fits beside its status, it goes under it. */
const STATUS_STACKS = '(max-width: 900px)'

const EntryCell = styled.div`
  display: grid;
  grid-template-columns: 32px minmax(0, 1fr);
  align-items: center;
  gap: 12px;
`

const cut = `
  display: block;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`

const EntryName = styled.div`
  min-width: 0;

  > a {
    ${cut}
    color: var(--color-text);
    font-weight: 500;
    text-decoration: none;
  }

  > a[data-mono] {
    font-family: var(--font-mono);
    font-size: 13px;
  }

  > a:hover {
    color: var(--color-primary);
  }

  > a:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: -2px;
    border-radius: 4px;
  }

  > small {
    display: none;
    color: var(--color-muted);
    font-size: 12px;
    line-height: 17px;
  }

  @media (max-width: 1080px) {
    > small {
      ${cut}
    }
  }
`

const About = styled.span`
  ${cut}
  color: var(--color-muted);
  font-size: 13px;

  > span:first-child {
    margin-right: 8px;
    vertical-align: -3px;
  }

  code {
    color: var(--color-text);
    font-family: var(--font-mono);
    font-size: 13px;
  }
`

const ListLine = styled.span`
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;

  > a {
    min-width: 0;
    overflow: hidden;
    color: var(--color-muted);
    text-decoration: none;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  > a:hover {
    color: var(--color-primary);
  }

  > a:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: -2px;
    border-radius: 4px;
  }
`

const Dispute = styled.span`
  display: block;
  padding-left: 16px;
  color: var(--color-muted);
  font-size: 12px;
  line-height: 17px;

  /* An address is read whole: it moves to the next line, never breaks. */
  a {
    color: inherit;
    font-family: var(--font-mono);
    white-space: nowrap;
    text-decoration: underline;
    text-decoration-color: var(--color-border-strong);
    text-underline-offset: 3px;
  }

  a:hover {
    color: var(--color-primary);
  }

  a:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 2px;
    border-radius: 4px;
  }
`

/* A phone's row: what came of the action over when it was taken. */
const Side = styled.span`
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  max-width: 42vw;
  color: var(--color-muted);
  font-size: 12px;
  line-height: 18px;
  text-align: right;
  white-space: nowrap;
`

const Foot = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px 16px;
  margin-top: 16px;
`

const Note = styled.p`
  margin: -4px 0 14px;
  color: var(--color-muted);
  font-size: var(--fs-small);
  line-height: var(--lh-small);
`

/** "Case 1148, challenged by 0x12…34". */
const DisputeLine = ({
  activity,
  address,
}: {
  activity: ProfileActivity
  address: string
}) => {
  if (!activity.disputed) return null
  const party = otherParty(activity, address)
  const self = activity.challenged && activity.asked
  return (
    <Dispute>
      {activity.disputeID !== undefined && `Case ${activity.disputeID}`}
      {activity.disputeID !== undefined && (party || self) && ' · '}
      {self
        ? 'its own request'
        : party && (
            <>
              {activity.challenged ? 'asked by ' : 'challenged by '}
              <Link to={`/address/${party}`} title={party}>
                {truncateMiddle(party)}
              </Link>
            </>
          )}
    </Dispute>
  )
}

/** What a row calls an entry whose fields were not read, or say nothing. */
const entryId = (activity: ProfileActivity) =>
  activity.itemID ? `Entry ${truncateMiddle(activity.itemID)}` : 'Entry'

export interface ActivityRowsProps {
  address: string
  rows: ProfileActivity[]
  /** What the entries are, where the profile itself did not carry it. */
  lines?: Map<string, EntryLine>
  /** Their names are on the way. */
  naming: boolean
  /** When an open request's challenge period ends, unix seconds. */
  closesOf: (activity: ProfileActivity) => number | undefined
  view: 'all' | ActionKind
  /** The rows are on several chains, so each says which. */
  manyChains: boolean
  now: number
}

const lineOf = (
  activity: ProfileActivity,
  lines?: Map<string, EntryLine>,
): EntryLine | undefined => activity.entry ?? lines?.get(entryKey(activity))

/**
 * The address an entry is about and the network it is on, for the column of
 * its own. An entry of a list of lists goes by the title of the list it adds,
 * so that list's address is told here; one that goes by its address alone is
 * not told it twice.
 */
const aboutOf = (
  line?: EntryLine,
): Partial<NonNullable<EntryLine['address']>> | undefined => {
  const { address, name } = line ?? {}
  if (address) return address
  if (name?.list) return name
  return name?.network
    ? { network: name.network, networkId: name.networkId }
    : undefined
}

const ActivityTable = ({
  address,
  rows,
  lines,
  naming,
  closesOf,
  view,
  manyChains,
  now,
}: ActivityRowsProps) => {
  const navigate = useNavigate()
  const stacks = useMediaQuery(STATUS_STACKS)
  // Kept while names are on the way, so no column comes and goes.
  const addresses =
    naming || rows.some((activity) => aboutOf(lineOf(activity, lines)))
  return (
    <Surface $padding="none" style={{ overflow: 'hidden' }}>
      <Grid aria-label="Actions" data-plain={addresses ? undefined : ''}>
        <colgroup>
          <col data-col="entry" />
          {addresses && <col data-col="address" />}
          <col data-col="list" />
          <col data-col="status" />
          <col data-col="when" />
        </colgroup>
        <thead>
          <tr>
            <th scope="col">Entry</th>
            {addresses && (
              <th scope="col" data-col="address">
                Address
              </th>
            )}
            <th scope="col">List</th>
            <th scope="col">Status</th>
            <th scope="col">When</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((activity) => {
            const line = lineOf(activity, lines)
            const name = line?.name
            const about = aboutOf(line)
            return (
              <tr
                key={activity.id}
                data-href={activity.href}
                onClick={(event) => {
                  // A press on a link is that link's alone.
                  if ((event.target as HTMLElement).closest('a, button')) return
                  navigate(activity.href)
                }}
              >
                <td>
                  <EntryCell>
                    <EntryPicture
                      entry={line}
                      logo={activity.registryLogo}
                      seed={activity.registryAddress}
                      size={32}
                    />
                    <EntryName>
                      <Link
                        to={activity.href}
                        title={line?.fields?.join('\n')}
                        aria-label={
                          name || !naming ? undefined : entryId(activity)
                        }
                        data-mono={name?.address && !name.list ? '' : undefined}
                      >
                        {name ? (
                          (name.list ?? name.text)
                        ) : naming ? (
                          <RowSkeleton />
                        ) : (
                          entryId(activity)
                        )}
                      </Link>
                      {about && (
                        <small>
                          {about.network && (
                            <NetworkName
                              network={about.networkId}
                              name={about.network}
                            />
                          )}
                          {about.network && about.text && ' · '}
                          {about.text && <code>{about.text}</code>}
                        </small>
                      )}
                    </EntryName>
                  </EntryCell>
                </td>
                {addresses && (
                  <td data-col="address">
                    {about && (
                      <About
                        title={[about.value, about.network]
                          .filter(Boolean)
                          .join(' · ')}
                      >
                        {about.networkId && (
                          <NetworkLogo network={about.networkId} />
                        )}
                        {about.text ? (
                          <>
                            <code>{about.text}</code>
                            {about.network && (
                              <VisuallyHidden>{about.network}</VisuallyHidden>
                            )}
                          </>
                        ) : (
                          about.network
                        )}
                      </About>
                    )}
                  </td>
                )}
                <td>
                  <ListLine>
                    {manyChains && (
                      <span title={chainName(activity.chainId)}>
                        <ChainLogo chainId={activity.chainId} size={16} />
                      </span>
                    )}
                    <Link
                      to={registryHref(activity)}
                      title={activity.registryTitle}
                    >
                      {activity.registryTitle}
                    </Link>
                    {activity.registryVerified && <VerifiedBadge size={14} />}
                  </ListLine>
                </td>
                <td>
                  <EntryStatus
                    status={actionStatus(
                      activity,
                      view,
                      now,
                      closesOf(activity),
                    )}
                    now={now}
                    stacked={stacks ? 'start' : undefined}
                  />
                  <DisputeLine activity={activity} address={address} />
                </td>
                <td>
                  <When timestamp={activity.timestamp} now={now} />
                </td>
              </tr>
            )
          })}
        </tbody>
      </Grid>
    </Surface>
  )
}

/** On a phone: the network and the list, since its picture tells neither. */
const forPhone = (line?: EntryLine): EntryLine | undefined =>
  line?.name && line.address
    ? {
        ...line,
        name: {
          ...line.name,
          network: line.address.network,
          networkId: line.address.networkId,
        },
        address: undefined,
      }
    : line

const ActivityPhoneRows = ({
  rows,
  lines,
  naming,
  closesOf,
  view,
  now,
}: ActivityRowsProps) => (
  <Surface $padding="none" style={{ overflow: 'hidden' }}>
    <EntryRows aria-label="Actions">
      {rows.map((activity) => {
        const line = lineOf(activity, lines)
        const status = actionStatus(activity, view, now, closesOf(activity))
        return (
          <li key={activity.id}>
            <EntryRowLink to={activity.href}>
              <EntryPicture
                entry={line}
                logo={activity.registryLogo}
                seed={activity.registryAddress}
              />
              {!line && naming ? (
                <RowSkeleton />
              ) : (
                <EntryWords
                  entry={
                    line?.name
                      ? forPhone(line)
                      : { ...line, name: { text: entryId(activity) } }
                  }
                  list={activity.registryTitle}
                  listAlways
                />
              )}
              <Side>
                <EntryStatus status={status} now={now} stacked="end" />
                {!status.deadline && !status.detail && (
                  <When timestamp={activity.timestamp} now={now} />
                )}
              </Side>
            </EntryRowLink>
          </li>
        )
      })}
    </EntryRows>
  </Surface>
)

const RowsWaiting = ({ count }: { count: number }) => (
  <Surface $padding="none" aria-hidden style={{ overflow: 'hidden' }}>
    <EntryRows as="div">
      {Array.from({ length: count }, (_, index) => (
        <div
          key={index}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            height: 54,
            padding: '0 16px',
            borderTop: index > 0 ? '1px solid var(--glass-border)' : undefined,
          }}
        >
          <SkeletonBlock
            $width="32px"
            $height="32px"
            style={{ flex: '0 0 auto', borderRadius: 10 }}
          />
          <SkeletonBlock $width="min(280px, 60%)" $height="12px" />
        </div>
      ))}
    </EntryRows>
  </Surface>
)

/* ---------- The section ---------- */

/** Room for up to this many lists side by side, each with its count. */
const CHIPS_FROM = '(min-width: 1240px)'
const CHIPS_MOST = 4

const Lists = styled(ListChips)`
  --chip-name: 12em;
  flex: 0 0 auto;
  flex-wrap: nowrap;

  &[data-many] {
    --chip-name: 8.5em;
  }
`

const NOUNS: Record<'all' | ActionKind, [one: string, many: string]> = {
  all: ['action', 'actions'],
  submission: ['submission', 'submissions'],
  removal: ['removal', 'removals'],
  challenge: ['challenge', 'challenges'],
}

export const ActivitySection = ({
  loading,
  query,
  onQuery,
  searching,
  searchPartial,
  status,
  statuses,
  onStatus,
  list,
  lists,
  onList,
  onReset,
  found,
  foundCapped,
  page,
  pageSize,
  onPage,
  toolbarRef,
  ...rows
}: ActivityRowsProps & {
  loading: boolean
  query: string
  onQuery: (value: string) => void
  /** The indexer is still looking through the entries not read yet. */
  searching: boolean
  /** It did not answer: only the entries read were searched. */
  searchPartial: boolean
  status: StatusFilter
  statuses: StatusOption[]
  onStatus: (value: StatusFilter) => void
  /** The chosen list's key, or 'all'. */
  list: string
  lists: ListOption[]
  onList: (key: string) => void
  /** Every filter and the search off. */
  onReset: () => void
  /** How many actions the filters and the search leave. */
  found: number
  /** There may be more than were found. */
  foundCapped: boolean
  page: number
  pageSize: number
  onPage: (page: number) => void
  toolbarRef: React.Ref<HTMLDivElement>
}) => {
  const phone = useMediaQuery(TOOLBAR_NARROW)
  const roomy = useMediaQuery(CHIPS_FROM)
  // Where they fit, the lists stand in the row: where somebody curates is
  // read without opening a menu.
  const sideBySide =
    roomy &&
    lists.length > 1 &&
    lists.length <= CHIPS_MOST &&
    (list === 'all' || lists.some((option) => option.key === list))
  const term = query.trim()
  const total = statuses.reduce(
    (sum, option) => (option.value === 'disputed' ? sum : sum + option.count),
    0,
  )
  const [one, many] = NOUNS[rows.view]
  const Rows = phone ? ActivityPhoneRows : ActivityTable
  return (
    <>
      <Toolbar role="region" aria-label="Filters" ref={toolbarRef}>
        <ToolbarSearch
          value={query}
          onChange={onQuery}
          placeholder="Name, address, list or case"
          found={searching || loading ? undefined : found}
          foundCapped={foundCapped}
        />
        {statuses.length > 1 || status !== 'any' ? (
          <SelectMenu<StatusFilter>
            label="Status"
            value={status}
            placeholder="None"
            options={[
              { value: 'any', label: 'All', count: formatInt(total) },
              ...statuses.map((option) => ({
                value: option.value,
                label: option.label,
                count: formatInt(option.count),
                divider: option.value === 'disputed',
              })),
            ]}
            onChange={onStatus}
            menuWidth={270}
          />
        ) : null}
        {sideBySide ? (
          <Lists
            data-many={lists.length > 3 || undefined}
            label="List"
            lists={lists}
            total={lists.reduce((sum, option) => sum + option.count, 0)}
            value={list === 'all' ? undefined : list}
            onChange={(key) => onList(key ?? 'all')}
          />
        ) : lists.length > 1 || list !== 'all' ? (
          <SelectMenu<string>
            label="List"
            value={list}
            placeholder="None"
            options={[
              { value: 'all', label: 'All' },
              ...lists.map((option, index) => ({
                value: option.key,
                label: option.title,
                count: formatInt(option.count),
                hint: rows.manyChains ? chainName(option.chainId) : undefined,
                divider: index === 0,
              })),
            ]}
            onChange={onList}
            menuWidth={320}
          />
        ) : null}
      </Toolbar>
      {searchPartial && term && (
        <Note role="status">
          The indexer did not answer, so only the entries read so far were
          searched.
        </Note>
      )}
      {loading ? (
        <RowsWaiting count={8} />
      ) : rows.rows.length > 0 ? (
        <Rows {...rows} />
      ) : searching ? (
        <RowsWaiting count={3} />
      ) : (
        <Surface $padding="none">
          <EmptyState
            icon={term ? 'search' : 'activity'}
            titleAs="h3"
            title={
              term
                ? `Nothing matches \u201C${term}\u201D`
                : `No ${many} match these filters`
            }
            action={
              <Button
                type="button"
                $variant="secondary"
                $size="sm"
                onClick={onReset}
              >
                {term ? 'Clear the search' : 'Clear the filters'}
              </Button>
            }
          >
            {term
              ? 'The search reads the entries, their addresses, the lists, the case numbers and the other side of each dispute.'
              : undefined}
          </EmptyState>
        </Surface>
      )}
      {!loading && found > 0 && (
        <Foot>
          <Small $muted>
            {found > pageSize
              ? `${formatInt((page - 1) * pageSize + 1)}–${formatInt(
                  Math.min(page * pageSize, found),
                )} of ${formatInt(found)}${foundCapped ? '+' : ''} ${many}`
              : `${formatInt(found)} ${found === 1 ? one : many}`}
          </Small>
          {found > pageSize && (
            <Pagination
              current={page}
              pageSize={pageSize}
              total={found}
              onChange={onPage}
            />
          )}
        </Foot>
      )}
    </>
  )
}

export default ActivitySection
