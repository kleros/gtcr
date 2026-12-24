import React from 'react'
import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from 'test/render'
import type { EntryLine } from 'utils/entry-name'

vi.mock('config/wagmi', () => ({ wagmiConfig: {} }))

import { ActivitySection } from './activity'
import { ActivityChart, axisTicks, roundTop } from './chart'
import { buildBadges, emptyStats, type ProfileActivity } from './data'
import { ProfileHead } from './head'
import type { CurateJury } from './jury'
import { RecordStrip } from './record'
import {
  jurorBadge,
  listOptions,
  rangeBuckets,
  recordOf,
  statusOptions,
  type ActionKind,
} from './view'

const ETHEREUM = 1
const GNOSIS = 100
const SEPOLIA = 11_155_111
const ME = '0x03f28fd8e91e5c821cc7aa4da3fed7c4de0102aa'
const OTHER = '0x20881b01ba2b8af95cc190aa3dee384720b7fef7'
const LIST = '0x00000000000000000000000000000000000000aa'
const DAY = 86_400
// Sunday 22 Nov 2026, 12:00 UTC.
const NOW = Date.UTC(2026, 10, 22, 12) / 1000

const action = (overrides: Partial<ProfileActivity> = {}): ProfileActivity => ({
  id: 'one',
  chainId: GNOSIS,
  registryAddress: LIST,
  registryTitle: 'Kleros Tokens',
  registryKind: 'standard',
  itemID: `0x${'1'.repeat(64)}`,
  actor: ME,
  kind: 'submission',
  asked: 'submission',
  status: 'Submitted',
  resolved: true,
  timestamp: NOW - 3 * DAY,
  href: `/tcr/100/${LIST}/0x01`,
  ...overrides,
})
const usdc: EntryLine = {
  name: { text: 'USD Coin' },
  address: { text: '0xa0b8…eb48', value: '0xa0b8…', network: 'Ethereum' },
  fields: ['Name: USD Coin', 'Symbol: USDC'],
}

describe('the chart', () => {
  it.each([
    [0, 5],
    [5, 5],
    [6, 6],
    [9, 9],
    [11, 15],
    [20, 20],
    [21, 30],
    [128, 150],
    [201, 300],
    [1_538, 2_000],
  ])('tops a highest column of %i at %i', (max, top) => {
    expect(roundTop(max)).toBe(top)
  })

  it.each([
    [1, [0]],
    [3, [0, 1, 2]],
    [26, [0, 6, 13, 19, 25]],
    [36, [0, 9, 18, 26, 35]],
  ])('labels %i columns at %j', (count, ticks) => {
    expect(axisTicks(count)).toEqual(ticks)
  })

  const draw = (activities: ProfileActivity[], onRange = () => {}) =>
    renderWithProviders(
      <ActivityChart
        buckets={rangeBuckets(activities, '30d', NOW)}
        range="30d"
        onRange={onRange}
      />,
    )

  it('reads the column under the pointer', () => {
    const { container } = draw([
      action({ timestamp: NOW }),
      action({ timestamp: NOW }),
      action({ timestamp: NOW, asked: undefined, challenged: true }),
    ])
    const plot = screen.getByRole('img', {
      name: 'Actions per day since 24 Oct 2026: 2 submissions and removals and 1 challenge in all.',
    })
    const columns = container.querySelectorAll('i')
    // A key each, then the day's challenges on top of its requests.
    expect(columns).toHaveLength(4)
    expect(within(plot).queryByText('22 Nov 2026')).toBeNull()
    fireEvent.pointerEnter(columns[3].parentElement as Element)
    expect(
      within(plot).getByText('22 Nov 2026').parentElement,
    ).toHaveTextContent('22 Nov 20262 requests · 1 challenge')
  })

  it('needs no key for one kind of action', () => {
    draw([action()])
    expect(screen.queryByText('Submissions and removals')).toBeNull()
    expect(screen.queryByText('Challenges')).toBeNull()
  })

  it('says a range is empty and keeps its switch', async () => {
    const onRange = vi.fn()
    draw([action({ timestamp: NOW - 200 * DAY })], onRange)
    expect(
      screen.getByText(
        'No submission, removal or challenge in the last 30 days',
      ),
    ).toBeVisible()
    await userEvent.click(screen.getByRole('radio', { name: '1Y' }))
    expect(onRange).toHaveBeenCalledWith('1y')
  })
})

describe('the head', () => {
  const show = (changes: Partial<React.ComponentProps<typeof ProfileHead>>) =>
    renderWithProviders(
      <ProfileHead
        address={ME}
        isYou={false}
        isZero={false}
        loading={false}
        roles={['Curator', 'Juror']}
        first={NOW - 40 * DAY}
        last={NOW - 3 * DAY}
        chains={[{ chainId: GNOSIS, stats: emptyStats() }]}
        scope="all"
        onScope={() => {}}
        now={NOW}
        {...changes}
      />,
    )
  const about = () => screen.getByRole('banner')

  it('writes the address whole, checksummed, and says what it is since when', () => {
    show({})
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
      '0x03F28fD8e91E5c821cc7Aa4DA3Fed7c4de0102aa',
    )
    expect(about()).toHaveTextContent('Curator and juror since 13 Oct 2026')
    expect(about()).toHaveTextContent('Last action 3 days ago')
    expect(
      screen.getByRole('link', {
        name: 'View on Blockscout, Gnosis (opens in a new tab)',
      }),
    ).toHaveAttribute('href', expect.stringMatching(new RegExp(ME, 'i')))
  })

  it('claims no first day when the oldest actions were not read', () => {
    show({ firstKnown: false })
    expect(about()).not.toHaveTextContent('since')
  })

  it('says what a wallet that did nothing is, and the zero address', () => {
    const { unmount } = show({ roles: [], first: undefined, last: undefined })
    expect(about()).toHaveTextContent('Not on Curate yet')
    unmount()
    show({ address: `0x${'0'.repeat(40)}`, isZero: true, roles: [] })
    expect(about()).toHaveTextContent('The zero address: nobody holds its key')
  })

  const on = (...ids: number[]) =>
    ids.map((chainId) => ({ chainId, stats: emptyStats() }))

  it('offers a chain only where there is a choice', () => {
    const { unmount } = show({ chains: on(GNOSIS) })
    expect(screen.queryByRole('radiogroup', { name: 'Chain' })).toBeNull()
    unmount()
    show({ chains: on(GNOSIS, ETHEREUM) })
    expect(
      screen.getAllByRole('radio').map(({ textContent }) => textContent),
    ).toEqual(['All chains', 'Gnosis', 'Ethereum'])
  })

  it('lets one main network stand for all of them', async () => {
    const onScope = vi.fn()
    show({ chains: on(SEPOLIA, GNOSIS), scope: SEPOLIA, onScope })
    expect(screen.queryByRole('radio', { name: 'All chains' })).toBeNull()
    expect(screen.getByRole('radio', { name: /Sepolia/ })).toBeChecked()
    await userEvent.click(screen.getByRole('radio', { name: 'Gnosis' }))
    expect(onScope).toHaveBeenCalledWith('all')
  })

  it('keeps the way back from a chain the address never used', () => {
    show({ chains: on(GNOSIS), scope: ETHEREUM })
    expect(screen.getByRole('radio', { name: 'Ethereum' })).toBeChecked()
    expect(screen.getByRole('radio', { name: 'Gnosis' })).not.toBeChecked()
  })
})

describe('the record', () => {
  const jury: CurateJury = {
    chains: {
      [ETHEREUM]: { seats: 0, cases: 0, votes: 0, voting: 0, capped: false },
      [GNOSIS]: { seats: 2, cases: 1, votes: 1, voting: 1, capped: false },
    },
    unreadChains: [],
  }
  const show = (
    activities: ProfileActivity[],
    changes: Partial<React.ComponentProps<typeof RecordStrip>> = {},
  ) =>
    renderWithProviders(
      <RecordStrip
        loading={false}
        records={(['submission', 'removal', 'challenge'] as ActionKind[]).map(
          (kind) => recordOf(activities, kind),
        )}
        lower={false}
        badges={buildBadges({
          ...emptyStats(),
          submissions: activities.length,
        })}
        juror={jurorBadge(jury, 'all', false)}
        hrefOf={(kind, result) => `?show=${kind}&status=${result}`}
        onOpen={() => {}}
        {...changes}
      />,
    )
  const cells = () =>
    within(screen.getByRole('list', { name: 'Record' })).getAllByRole(
      'listitem',
    )

  it('leads each count to the actions behind it', async () => {
    const onOpen = vi.fn()
    show(
      [
        action(),
        action(),
        action({ resolved: false }),
        action({ disputed: true, disputeOutcome: 'Reject' }),
      ],
      { onOpen },
    )
    const [submitted, removed] = cells()
    expect(submitted).toHaveTextContent(/^Entries submitted4/)
    expect(
      within(submitted)
        .getAllByRole('link')
        .map((link) => [link.textContent, link.getAttribute('href')]),
    ).toEqual([
      ['2 accepted', '/?show=submission&status=yes'],
      ['1 open', '/?show=submission&status=open'],
      ['1 rejected', '/?show=submission&status=no'],
    ])
    await userEvent.click(screen.getByRole('link', { name: '1 rejected' }))
    expect(onOpen).toHaveBeenCalledOnce()
    // Nothing done says so, and links nowhere.
    expect(removed).toHaveTextContent(/^Removals requested0/)
    expect(within(removed).queryByRole('link')).toBeNull()
  })

  it('stands each badge under what earns it, with what the next level asks', () => {
    show([action()])
    const [submitted] = cells()
    expect(submitted).toHaveTextContent(
      /Librarian · level 1Level 2 at \d+ submissions/,
    )
  })

  it('says “or more” when some of it could not be read', () => {
    show([action()], { lower: true })
    expect(cells()[0]).toHaveTextContent(/^Entries submitted1\+ or more/)
  })

  it('tells the juror’s part in words', () => {
    show([action()])
    expect(cells()[3]).toHaveTextContent(
      /^Juror seats2in 1 dispute · 1 voted · 1 still voting/,
    )
  })

  it('never shows an unread court as zero seats', () => {
    show([action()], {
      juror: jurorBadge(
        { chains: {}, unreadChains: [ETHEREUM, GNOSIS] },
        'all',
        false,
      ),
    })
    expect(cells()[3]).toHaveTextContent(
      'Juror seats—The court’s index did not answer',
    )
  })
})

describe('the actions', () => {
  const show = (
    rows: ProfileActivity[],
    changes: Partial<React.ComponentProps<typeof ActivitySection>> = {},
  ) =>
    renderWithProviders(
      <ActivitySection
        address={ME}
        loading={false}
        rows={rows}
        naming={false}
        closesOf={() => undefined}
        view="all"
        manyChains={false}
        now={NOW}
        query=""
        onQuery={() => {}}
        searching={false}
        searchPartial={false}
        status="any"
        statuses={statusOptions(rows, 'all')}
        onStatus={() => {}}
        list="all"
        lists={listOptions(rows)}
        onList={() => {}}
        onReset={() => {}}
        found={rows.length}
        foundCapped={false}
        page={1}
        pageSize={20}
        onPage={() => {}}
        toolbarRef={null}
        {...changes}
      />,
    )
  const headings = () =>
    screen.getAllByRole('columnheader').map(({ textContent }) => textContent)
  const body = () => screen.getAllByRole('row').slice(1)

  it('reads: the entry, its address, its list, what came of it, when', () => {
    show([action({ entry: usdc })])
    expect(headings()).toEqual(['Entry', 'Address', 'List', 'Status', 'When'])
    const [row] = body()
    expect(within(row).getByRole('link', { name: 'USD Coin' })).toHaveAttribute(
      'href',
      `/tcr/100/${LIST}/0x01`,
    )
    expect(row).toHaveTextContent('0xa0b8…eb48Ethereum')
    expect(within(row).getByText('Accepted')).toBeVisible()
    expect(within(row).getByText('3 days ago')).toBeVisible()
    expect(screen.getByText('1 action')).toBeVisible()
  })

  it('has no Address column when no entry on show has one', () => {
    show([action({ entry: { name: { text: '@kleros' }, fields: [] } })])
    expect(headings()).toEqual(['Entry', 'List', 'Status', 'When'])
  })

  it('tells the address of a list that is itself an entry', () => {
    show([
      action({
        entry: {
          name: {
            text: '0x6626…59f2',
            value: '0x66260c69d03837016d88c9877e61e08ef74c59f2',
            address: true,
            list: 'Address Tags',
          },
          fields: [],
        },
      }),
    ])
    expect(headings()).toContain('Address')
    expect(body()[0]).toHaveTextContent('Address Tags0x6626…59f2')
  })

  it('names the case and the other side, both ways', () => {
    const disputed = { disputed: true, disputeID: '1148' }
    show([
      action({ id: 'a', ...disputed, secondaryActor: OTHER }),
      action({
        id: 'b',
        ...disputed,
        kind: 'challenge',
        asked: undefined,
        challenged: true,
        actor: OTHER,
        secondaryActor: ME,
      }),
      action({ id: 'c', ...disputed, challenged: true, secondaryActor: ME }),
    ])
    const [mine, theirs, own] = body()
    expect(mine).toHaveTextContent('Case 1148 · challenged by 0x2088…fef7')
    expect(theirs).toHaveTextContent('Case 1148 · asked by 0x2088…fef7')
    expect(own).toHaveTextContent('Case 1148 · its own request')
    expect(within(theirs).getByTitle(OTHER)).toHaveAttribute(
      'href',
      `/address/${OTHER}`,
    )
  })

  it('counts an open request down', () => {
    show([action({ resolved: false })], { closesOf: () => NOW + 2 * DAY })
    expect(body()[0]).toHaveTextContent('Submitted')
    expect(body()[0]).toHaveTextContent('2d')
  })

  it('goes by its id when an entry could not be read, and waits while it is', () => {
    const { unmount } = show([action()])
    expect(body()[0]).toHaveTextContent('Entry 0x1111…1111')
    unmount()
    show([action()], { naming: true })
    expect(body()[0]).not.toHaveTextContent('Entry 0x')
    expect(
      screen.getByRole('link', { name: 'Entry 0x1111…1111' }),
    ).toBeInTheDocument()
  })

  it('offers a filter only where there is something to choose', () => {
    const { unmount } = show([action(), action({ id: 'b' })])
    expect(screen.queryByRole('combobox')).toBeNull()
    unmount()
    show([
      action(),
      action({ id: 'b', resolved: false }),
      action({ id: 'c', registryAddress: OTHER, registryTitle: 'CDN' }),
    ])
    expect(screen.getByRole('combobox', { name: 'Status: All' })).toBeVisible()
    expect(screen.getByRole('combobox', { name: 'List: All' })).toBeVisible()
  })

  it('sets a few lists side by side where they fit, each with its count', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('min-width'),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }))
    const onList = vi.fn()
    const rows = [
      action(),
      action({ id: 'b' }),
      action({ id: 'c', registryAddress: OTHER, registryTitle: 'CDN' }),
    ]
    show(rows, { onList })
    const group = screen.getByRole('group', { name: 'List' })
    expect(
      within(group).getByRole('button', { name: /^All\s*3$/ }),
    ).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(
      within(group).getByRole('button', { name: /CDN\s*1/ }),
    )
    expect(onList).toHaveBeenCalledWith(
      listOptions(rows).find((option) => option.title === 'CDN')?.key,
    )
    vi.unstubAllGlobals()
  })

  it('says what was searched when nothing matches', async () => {
    const onReset = vi.fn()
    show([], { query: 'zzzz', found: 0, onReset })
    expect(
      screen.getByRole('heading', { name: 'Nothing matches “zzzz”' }),
    ).toBeVisible()
    // The field has its own; this one stands where the rows would be.
    const [, clear] = screen.getAllByRole('button', {
      name: 'Clear the search',
    })
    await userEvent.click(clear)
    expect(onReset).toHaveBeenCalledOnce()
  })

  it('says when the indexer did not search the entries not read yet', () => {
    show([], { query: 'usdc', found: 0, searchPartial: true })
    expect(
      screen.getByText(
        'The indexer did not answer, so only the entries read so far were searched.',
      ),
    ).toBeVisible()
  })

  it('counts the page it is on', () => {
    show([action()], { found: 1_185, page: 3 })
    expect(screen.getByText('41–60 of 1,185 actions')).toBeVisible()
  })

  it('is one link a row on a phone: the entry, its list, what came of it', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('max-width: 720px'),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
    }))
    show([action({ entry: usdc })])
    expect(screen.queryByRole('table')).toBeNull()
    const [row] = within(
      screen.getByRole('list', { name: 'Actions' }),
    ).getAllByRole('listitem')
    expect(within(row).getAllByRole('link')).toHaveLength(1)
    expect(row).toHaveTextContent('USD Coin')
    expect(row).toHaveTextContent('Ethereum')
    expect(row).toHaveTextContent('Kleros Tokens')
    expect(row).toHaveTextContent('Accepted')
    expect(row).toHaveTextContent('3 days ago')
  })
})
