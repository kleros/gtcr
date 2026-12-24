import React from 'react'
import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Route, Routes, useLocation } from 'react-router-dom'
import { renderWithProviders } from 'test/render'
import type { DashboardRegistry } from 'pages/dashboard/types'
import BrowsePage from '.'

const GNOSIS = 100
const NOW = Math.floor(Date.now() / 1000)
const DAY = 86_400

const { useLists, retry } = vi.hoisted(() => ({
  useLists: vi.fn(),
  retry: vi.fn(),
}))
vi.mock('./use-lists', () => ({ useLists }))
vi.mock('./avatar', () => ({ Avatar: () => null }))
vi.mock('./metadata', () => ({
  useCompletedRegistries: () => (registry: unknown) => registry,
}))

let next = 0
const list = (
  title: string,
  changes: Partial<DashboardRegistry> = {},
): DashboardRegistry => {
  next += 1
  const address = `0x${next.toString(16).padStart(40, '0')}`
  return {
    id: address,
    address,
    chainId: GNOSIS,
    kind: 'standard',
    title,
    description: `What ${title} is for`,
    itemCount: 1,
    activeCount: 0,
    pendingCount: 0,
    disputeCount: 0,
    trustStatus: 'unverified',
    ...changes,
  }
}

const TOKENS = list('Kleros Tokens', {
  trustStatus: 'verified',
  itemCount: 7401,
  pendingCount: 74,
  disputeCount: 3,
  lastActivityAt: NOW - 3 * 3600,
})
const VAULTS = list('Battletested Vaults', {
  trustStatus: 'verified',
  kind: 'permanent',
  itemCount: 2,
  lastActivityAt: NOW - 160 * DAY,
})
const OLD_TOKENS = list('Old Tokens', {
  itemCount: 1264,
  lastActivityAt: NOW - 1200 * DAY,
  createdAt: Date.UTC(2023, 3, 10) / 1000,
  createdAtExact: true,
})
const EMPTY = list('Somebody’s tokens', { itemCount: 0 })

const load = (changes: Record<string, unknown> = {}) =>
  useLists.mockReturnValue({
    lists: [TOKENS, VAULTS, OLD_TOKENS, EMPTY],
    mainnetsLoaded: true,
    generatedAt: Date.now(),
    unanswered: false,
    loading: false,
    failed: false,
    refreshing: false,
    listsMissing: [],
    standingMissing: [],
    retry,
    ...changes,
  })

const Where = () => <output data-testid="where">{useLocation().search}</output>
const browse = (search = '') =>
  renderWithProviders(
    <>
      <Routes>
        <Route path="/browse" element={<BrowsePage />} />
        <Route path="/tcr/:chain/:list" element={<p>The list’s page</p>} />
      </Routes>
      <Where />
    </>,
    { route: `/browse${search}` },
  )

const names = () =>
  within(screen.getByRole('table'))
    .getAllByRole('link')
    .map((link) => link.textContent)
const tab = (name: RegExp) =>
  within(screen.getByRole('navigation', { name: 'Which lists' })).getByRole(
    'link',
    { name },
  )
const cells = (name: RegExp) =>
  within(screen.getByRole('row', { name }))
    .getAllByRole('cell')
    .map((cell) => cell.textContent)

beforeEach(() => {
  vi.clearAllMocks()
  load()
})

describe('Browse', () => {
  it('sums the chosen chains in a line, and leads to what can be challenged', () => {
    browse()
    expect(
      screen.getByText(/entries on Ethereum and Gnosis/),
    ).toHaveTextContent('8,741 entries on Ethereum and Gnosis')
    expect(
      screen.getByRole('link', { name: '71 open to challenge' }),
    ).toHaveAttribute('href', '/review')
  })

  it('opens on the Kleros Verified lists, with how many the others hold', () => {
    browse()
    expect(tab(/Kleros Verified/)).toHaveAttribute('aria-current', 'true')
    expect(tab(/Kleros Verified/)).toHaveTextContent('Kleros Verified2')
    expect(tab(/Community/)).toHaveTextContent('Community2')
    expect(tab(/^All/)).toHaveTextContent('All4')
    expect(names()).toEqual(['Kleros Tokens', 'Battletested Vaults'])
  })

  it('says what each list is for, what is open on it and when it was last used', () => {
    browse()
    const [name, entries, open, court, when] = cells(/Kleros Tokens/)
    expect(name).toMatch(/Gnosis.*What Kleros Tokens is for/)
    expect([entries, open, court, when]).toEqual([
      '7,475',
      '71',
      '3',
      '3 hours ago',
    ])
    // A Stake list's entries can always be challenged: no count stands there.
    expect(cells(/Battletested/)[2]).toContain('open to challenge at any time')
  })

  it('counts what each tab holds of a search', async () => {
    const user = userEvent.setup()
    browse()
    await user.type(
      screen.getByRole('searchbox', { name: /Search name, address/ }),
      'token',
    )
    expect(tab(/Kleros Verified/)).toHaveTextContent('Kleros Verified1')
    expect(tab(/Community/)).toHaveTextContent('Community2')
    expect(screen.getByText('1 Kleros Verified list found')).toBeInTheDocument()
    await user.click(tab(/Community/))
    expect(names()).toEqual(['Old Tokens', 'Somebody’s tokens'])
    expect(screen.getByTestId('where')).toHaveTextContent(
      '?q=token&trust=community',
    )
  })

  it('leads to the other lists when only they match', async () => {
    const user = userEvent.setup()
    browse('?q=old')
    expect(
      screen.getByText('No Kleros Verified lists match'),
    ).toBeInTheDocument()
    await user.click(
      screen.getByRole('button', { name: 'Show 1 Community list' }),
    )
    expect(names()).toEqual(['Old Tokens'])
  })

  it('orders by a heading, and marks it', async () => {
    const user = userEvent.setup()
    browse('?trust=all')
    expect(
      screen.getByRole('columnheader', { name: 'Latest request' }),
    ).toHaveAttribute('aria-sort', 'descending')
    await user.click(screen.getByRole('button', { name: 'List' }))
    expect(screen.getByTestId('where')).toHaveTextContent(
      '?trust=all&sort=name',
    )
    expect(names()).toEqual([
      'Battletested Vaults',
      'Kleros Tokens',
      'Old Tokens',
      'Somebody’s tokens',
    ])
    expect(screen.getByRole('columnheader', { name: 'List' })).toHaveAttribute(
      'aria-sort',
      'ascending',
    )
    expect(
      screen.getByRole('columnheader', { name: 'Latest request' }),
    ).not.toHaveAttribute('aria-sort')
  })

  it('shows the day a list was created only while the newest come first', () => {
    browse('?trust=all&sort=recent-creation')
    expect(
      screen.getByRole('columnheader', { name: 'Created' }),
    ).toBeInTheDocument()
    expect(cells(/Old Tokens/)[4]).toBe('10 Apr 2023')
    // Not known from the chain: not guessed.
    expect(cells(/Kleros Tokens/)[4]).toContain('not known')
  })

  it('says how to be verified, on each chain that has a list of lists', () => {
    browse()
    const rail = screen.getByRole('complementary', {
      name: 'Verification and activity',
    })
    expect(
      within(rail).getByRole('link', { name: 'Submit your list on Gnosis' }),
    ).toHaveAttribute('href', expect.stringMatching(/^\/tcr\/100\/.*\/submit$/))
    expect(rail).toHaveTextContent('No requests on these lists yet.')
  })

  it('shows the five latest requests, in the chosen chains', () => {
    const request = (n: number, chainId = 100) => ({
      id: `r${n}`,
      chainId,
      registryAddress: TOKENS.address,
      registryTitle: 'Kleros Tokens',
      entry: { name: { text: `Entry ${n}` } },
      kind: 'submission',
      status: 'Submitted',
      timestamp: Math.floor(Date.now() / 1000) - n * 3600,
      href: `/tcr/${chainId}/list/${n}`,
    })
    load({
      activities: [1, 2, 3, 4, 5, 6].map((n) => request(n, n === 1 ? 1 : 100)),
    })
    browse('?chain=100')
    const feed = screen.getByRole('region', { name: 'Latest requests' })
    expect(
      within(feed)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href')),
    ).toEqual([2, 3, 4, 5, 6].map((n) => `/tcr/100/list/${n}`))
    expect(feed).toHaveTextContent('Entry 2Submitted 2h ago · Kleros Tokens')
  })

  it('opens a list wherever its row is pressed', () => {
    browse()
    fireEvent.click(screen.getByText('What Kleros Tokens is for'))
    expect(screen.getByText('The list’s page')).toBeInTheDocument()
  })

  it('keeps old links to a layout or a kind working', () => {
    browse('?view=cards&trust=unverified&kind=light')
    expect(tab(/Community/)).toHaveAttribute('aria-current', 'true')
    expect(names()).toEqual(['Old Tokens', 'Somebody’s tokens'])
    expect(
      screen.getByRole('combobox', { name: 'Type: Standard' }),
    ).toBeInTheDocument()
  })

  it('gives no count that may be short, and says which chain is missing', async () => {
    const user = userEvent.setup()
    load({ listsMissing: [1] })
    browse()
    expect(tab(/Kleros Verified/)).toHaveTextContent(/^Kleros Verified$/)
    expect(screen.queryByText(/entries on/)).not.toBeInTheDocument()
    expect(
      screen.getByText(/Some lists on Ethereum did not load/),
    ).toBeInTheDocument()
    expect(names()).toContain('Kleros Tokens')
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(retry).toHaveBeenCalledTimes(1)
  })

  it('holds the table’s place while it loads, its counts too', () => {
    load({ lists: [], loading: true, generatedAt: undefined })
    browse()
    expect(screen.getByText('Connecting to the indexers')).toBeInTheDocument()
    expect(document.querySelector('[aria-busy="true"] table')).not.toBeNull()
    expect(tab(/Community/)).toHaveTextContent(/^Community$/)
    expect(screen.queryByText('No lists match')).not.toBeInTheDocument()
  })

  it('says when nothing answered', async () => {
    const user = userEvent.setup()
    load({ lists: [], failed: true, generatedAt: undefined })
    browse()
    expect(screen.getByText('Lists could not be loaded')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(retry).toHaveBeenCalledTimes(1)
  })

  it('goes back to the first page when a filter changes', async () => {
    const user = userEvent.setup()
    load({
      lists: Array.from({ length: 45 }, (_, index) =>
        list(`List ${index + 1}`, { lastActivityAt: NOW - index * DAY }),
      ),
    })
    browse('?trust=all&page=3')
    expect(names()).toHaveLength(5)
    expect(screen.getByText('41–45 of 45 lists')).toBeInTheDocument()
    await user.type(screen.getByRole('searchbox'), 'List 1')
    expect(screen.getByTestId('where')).not.toHaveTextContent('page')
    expect(names()[0]).toBe('List 1')
  })
})
