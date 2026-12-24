import React from 'react'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from 'test/render'
import type { RawOpenEntry } from './data'

const NOW = Math.floor(Date.now() / 1000)
const TAGS = `0x${'a'.repeat(40)}`
const TOKENS = `0x${'b'.repeat(40)}`
const ALICE = `0x${'5'.repeat(40)}`
const id = (n: number) => `0x${String(n).padStart(64, '0')}`

const read = vi.hoisted(() => ({
  request: vi.fn(),
  periods: vi.fn(),
  account: undefined as string | undefined,
  wide: true,
}))

vi.mock('utils/indexer-request', () => ({ request: read.request }))
vi.mock('pages/dashboard/challenge-windows', () => ({
  readChallengePeriods: read.periods,
}))
vi.mock('utils/registry-metadata', () => ({
  readRegistryMetadata: async () => null,
}))
vi.mock('wagmi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('wagmi')>()),
  useAccount: () => ({ address: read.account }),
}))
// What the panel reads of its own for one entry has tests of its own.
vi.mock('components/curate/entry-checks', () => ({
  EntryChecks: () => <p>checks of this entry</p>,
}))
vi.mock('./challenge-deposit', () => ({
  useChallengeDeposit: () => ({ failed: false, retry: () => {} }),
}))
vi.mock('hooks/use-tcr-meta-evidence', () => ({
  default: () => ({ data: { fileURI: '/ipfs/QmPolicy/policy.pdf' } }),
}))
vi.mock('components/listing-criteria-link', () => ({
  default: ({ children }: { children: React.ReactNode }) => (
    <a href="/policy">{children}</a>
  ),
}))
vi.mock('pages/guide/hooks', async (importOriginal) => ({
  ...(await importOriginal<typeof import('pages/guide/hooks')>()),
  useMediaQuery: () => read.wide,
}))

import Review from '.'

const raw = (
  n: number,
  name: string,
  changes: Partial<RawOpenEntry> = {},
): RawOpenEntry => ({
  id: `${id(n)}@${changes.registry_id ?? TAGS}-0`,
  chainId: 100,
  registry_id: TAGS,
  requestType: 'RegistrationRequested',
  requester: ALICE,
  deposit: '30000000000000000000',
  // The first is the newest, and closes last.
  submissionTime: NOW - n * 3_600,
  registry: { title: 'Address Tags' },
  item: {
    itemID: id(n),
    props: [
      { label: 'Name', value: name, itemType: 'text', isIdentifier: true },
    ],
  },
  ...changes,
})

const QUEUE = [
  raw(1, 'First router'),
  raw(2, 'Second router'),
  raw(3, 'Third token', {
    registry_id: TOKENS,
    registry: { title: 'Kleros Tokens' },
  }),
]

/** The indexer's answer: the open requests of the networks asked about. */
const indexed = (entries: RawOpenEntry[]) =>
  read.request.mockImplementation(
    async (_url: string, _query: unknown, asked: { chainIds: number[] }) => ({
      LRequest: entries.filter(({ chainId }) =>
        asked.chainIds.includes(chainId),
      ),
    }),
  )

const Where = () => {
  const { pathname, search } = useLocation()
  return <output data-testid="where">{pathname + search}</output>
}
const where = () =>
  new URL(screen.getByTestId('where').textContent ?? '', 'https://curate.test')
const openName = () =>
  within(screen.getByRole('article', { name: 'Open request' })).getByRole(
    'heading',
    { level: 2 },
  ).textContent

const page = async (route = '/review') => {
  const view = renderWithProviders(
    <>
      <Routes>
        <Route path="/review" element={<Review />} />
        <Route path="*" element={<p>another page</p>} />
      </Routes>
      <Where />
    </>,
    { route },
  )
  await screen.findByRole('link', { name: /First router/ })
  return view
}

beforeEach(() => {
  indexed(QUEUE)
  read.periods.mockImplementation(
    async (_chain: number, addresses: string[]) =>
      new Map(addresses.map((address) => [address, 2 * 86_400])),
  )
  read.account = undefined
  read.wide = true
  window.localStorage.clear()
  window.scrollTo = vi.fn() as never
})
afterEach(() => vi.clearAllMocks())

describe('Review, beside its queue', () => {
  it('opens the match of a pasted search, not the entry before it', async () => {
    const user = userEvent.setup()
    await page()
    await waitFor(() => expect(openName()).toBe('First router'))
    await user.click(screen.getByRole('searchbox'))
    await user.paste('third')
    await waitFor(() => expect(openName()).toBe('Third token'))
  })

  it('keeps to the networks of its link, and offers the others', async () => {
    indexed([...QUEUE, raw(4, 'Mainnet router', { chainId: 1 })])
    await page('/review?chain=100')
    expect(
      screen.getByText(/requests are open to challenge/),
    ).toHaveTextContent('3 requests are open to challenge on Gnosis')
    expect(screen.queryByRole('link', { name: /Mainnet router/ })).toBeNull()
    expect(
      screen.getByRole('link', { name: 'Show every network' }),
    ).toHaveAttribute('href', '/review')
  })

  it('opens the newest request, and says what there is', async () => {
    await page()
    await waitFor(() => expect(openName()).toBe('First router'))
    expect(screen.getByText('1 of 3')).toBeInTheDocument()
    expect(
      screen.getByText(/requests are open to challenge/),
    ).toHaveTextContent(
      '3 requests are open to challenge, with 90 xDAI in bounties.',
    )
    expect(where().searchParams.get('entry')).toBe(`100/${TAGS}/${id(1)}`)
  })

  it('keeps the order by deadline one press away', async () => {
    const user = userEvent.setup()
    await page()
    await waitFor(() => expect(openName()).toBe('First router'))
    expect(
      screen.getByRole('link', { name: /First router/ }),
    ).toHaveTextContent('1h ago')
    await user.click(screen.getByRole('radio', { name: 'Closing soonest' }))
    await waitFor(() => expect(openName()).toBe('Third token'))
    expect(where().searchParams.get('sort')).toBe('closing')
    expect(screen.getByRole('link', { name: /Third token/ })).toHaveTextContent(
      '1d 20h left',
    )
  })

  it('marks what a new submitter sent, once their record is read', async () => {
    const BOB = `0x${'6'.repeat(40)}`
    const queue = [QUEUE[0], { ...QUEUE[1], requester: BOB }]
    read.request.mockImplementation(
      async (_url: string, query: unknown, asked?: { chainIds?: number[] }) => {
        if (String(query).includes('Newcomers'))
          return { r0: new Array(20).fill({ id: 'x' }), r1: [{ id: 'y' }] }
        return { LRequest: asked?.chainIds?.includes(100) ? queue : [] }
      },
    )
    await page()
    expect(await screen.findAllByText('New submitter')).toHaveLength(1)
    expect(
      screen.getByRole('link', { name: /Second router/ }),
    ).toHaveTextContent('New submitter')
  })

  it('steps with J and K, and leaves the keys alone in the search', async () => {
    const user = userEvent.setup()
    await page()
    await waitFor(() => expect(openName()).toBe('First router'))
    await user.keyboard('j')
    await waitFor(() => expect(openName()).toBe('Second router'))
    await user.keyboard('k')
    await waitFor(() => expect(openName()).toBe('First router'))

    await user.keyboard('/')
    expect(screen.getByRole('searchbox')).toHaveFocus()
    await user.keyboard('jk')
    expect(screen.getByRole('searchbox')).toHaveValue('jk')
    expect(await screen.findByText('No open request matches.')).toBeVisible()
  })

  it('marks an entry and goes on, and remembers it in this browser', async () => {
    const user = userEvent.setup()
    const { unmount } = await page()
    await waitFor(() => expect(openName()).toBe('First router'))
    await user.click(screen.getByRole('button', { name: /Mark as checked/ }))
    await waitFor(() => expect(openName()).toBe('Second router'))
    const row = screen.getByRole('link', { name: /First router/ })
    expect(row).toHaveTextContent('Checked')

    await user.click(screen.getByRole('button', { name: 'Hide 1 checked' }))
    expect(screen.queryByRole('link', { name: /First router/ })).toBeNull()

    unmount()
    await page()
    expect(
      screen.getByRole('link', { name: /First router/ }),
    ).toHaveTextContent('Checked')
  })

  it('shows one list, and starts from its first request', async () => {
    const user = userEvent.setup()
    await page()
    await user.click(screen.getByRole('button', { name: /Kleros Tokens/ }))
    await waitFor(() => expect(openName()).toBe('Third token'))
    expect(screen.getByText('1 of 1')).toBeInTheDocument()
    expect(where().searchParams.get('list')).toBe(`100:${TOKENS}`)
  })

  it('leads to the entry’s own page to challenge', async () => {
    const user = userEvent.setup()
    await page()
    await waitFor(() => expect(openName()).toBe('First router'))
    expect(screen.getByRole('link', { name: /^Challenge/ })).toHaveAttribute(
      'href',
      `/tcr/100/${TAGS}/${id(1)}?action=challenge`,
    )
    await user.keyboard('c')
    await waitFor(() =>
      expect(where().pathname).toBe(`/tcr/100/${TAGS}/${id(1)}`),
    )
  })

  it('has its keys turned off, but for the one that shows them', async () => {
    const user = userEvent.setup()
    await page()
    await waitFor(() => expect(openName()).toBe('First router'))
    await user.keyboard('?')
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('switch'))
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await user.keyboard('j')
    expect(openName()).toBe('First router')
    await user.keyboard('?')
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
  })

  it('moves through the queue with the arrows, as one stop for Tab', async () => {
    await page()
    await waitFor(() => expect(openName()).toBe('First router'))
    const rows = within(screen.getByRole('list', { name: /newest first/ }))
    expect(
      rows.getAllByRole('link').filter((link) => link.tabIndex === 0),
    ).toHaveLength(1)
    fireEvent.keyDown(rows.getByRole('link', { name: /First router/ }), {
      key: 'ArrowDown',
    })
    await waitFor(() => expect(openName()).toBe('Second router'))
    await waitFor(() =>
      expect(rows.getByRole('link', { name: /Second router/ })).toHaveFocus(),
    )
  })

  it('says whose request it is, and why a removal is asked for', async () => {
    read.account = ALICE
    indexed([
      raw(1, 'First router', {
        requestType: 'ClearingRequested',
        evidenceGroup: {
          evidences: [
            { party: ALICE, title: 'Wrong tag', description: 'It moved.' },
          ],
        },
      }),
    ])
    await page()
    const panel = await screen.findByRole('article', { name: 'Open request' })
    expect(panel).toHaveTextContent('Removal request')
    expect(panel).toHaveTextContent('Yours')
    expect(panel).toHaveTextContent('You made this request.')
    expect(
      within(panel).getByRole('region', { name: 'Why it should be removed' }),
    ).toHaveTextContent('Wrong tagIt moved.')
  })

  it('keeps an entry that was challenged while it was open, and says so', async () => {
    const { queryClient } = await page()
    await waitFor(() => expect(openName()).toBe('First router'))
    indexed(QUEUE.slice(1))
    await queryClient.refetchQueries({ queryKey: ['openEntries'] })
    expect(
      await screen.findByText(/This request is no longer open/),
    ).toBeInTheDocument()
    expect(openName()).toBe('First router')
    expect(screen.queryByRole('link', { name: /^Challenge/ })).toBeNull()
  })

  it('keeps the queue on screen while a new list’s period is read', async () => {
    const { queryClient } = await page()
    await waitFor(() => expect(openName()).toBe('First router'))
    read.periods.mockReturnValue(new Promise(() => {}))
    indexed([
      raw(4, 'New market', {
        registry_id: `0x${'c'.repeat(40)}`,
        registry: { title: 'Markets' },
      }),
      ...QUEUE,
    ])
    await queryClient.refetchQueries({ queryKey: ['openEntries'] })
    expect(await screen.findByText('New market')).toBeInTheDocument()
    expect(openName()).toBe('First router')
  })

  it('opens a link’s request though the filter is on another network', async () => {
    await page(`/review?chain=1&entry=100/${TAGS}/${id(1)}`)
    await waitFor(() => expect(openName()).toBe('First router'))
    expect(screen.queryByText(/no longer open/)).toBeNull()
  })

  it('says a link’s request is closed when it is', async () => {
    await page(`/review?entry=100/${TAGS}/${id(99)}`)
    expect(
      screen.getByRole('heading', { name: 'This request is no longer open' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'See the entry’s page' }),
    ).toHaveAttribute('href', `/tcr/100/${TAGS}/${id(99)}`)
  })
})

describe('Review, when something is missing', () => {
  it('claims no deadline it could not read', async () => {
    read.periods.mockResolvedValue(new Map())
    await page()
    expect(
      screen.getByText(/requests have not been challenged/),
    ).toBeInTheDocument()
    expect(screen.getByText(/the challenge period did not load/)).toBeVisible()
    expect(screen.queryByText(/open to challenge, with/)).toBeNull()
  })

  it('says when nothing is open', async () => {
    indexed([])
    renderWithProviders(<Review />, { route: '/review' })
    expect(
      await screen.findByRole('heading', {
        name: 'Nothing to review right now',
      }),
    ).toBeInTheDocument()
  })

  it('says when the requests did not load, and tries again', async () => {
    read.request.mockRejectedValueOnce(new Error('429'))
    const user = userEvent.setup()
    renderWithProviders(<Review />, { route: '/review' })
    expect(
      await screen.findByRole('heading', {
        name: 'The open requests did not load',
      }),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(
      await screen.findByRole('link', { name: /First router/ }),
    ).toBeInTheDocument()
  })
})

describe('Review, on a narrow screen', () => {
  beforeEach(() => {
    read.wide = false
  })

  it('is the queue until an entry is opened, and goes back to it', async () => {
    const user = userEvent.setup()
    await page()
    expect(screen.queryByRole('article')).toBeNull()
    expect(where().searchParams.get('entry')).toBeNull()

    await user.click(screen.getByRole('link', { name: /Second router/ }))
    await waitFor(() => expect(openName()).toBe('Second router'))
    expect(screen.queryByRole('heading', { name: 'Review' })).toBeNull()

    await user.click(screen.getByRole('button', { name: 'All requests' }))
    await waitFor(() => expect(screen.queryByRole('article')).toBeNull())
    expect(screen.getByRole('heading', { name: 'Review' })).toBeInTheDocument()
  })

  it('goes on to the next entry when one is marked, then back', async () => {
    const user = userEvent.setup()
    indexed(QUEUE.slice(0, 2))
    await page()
    await user.click(screen.getByRole('link', { name: /First router/ }))
    const mark = () => screen.getByRole('button', { name: 'Mark as checked' })
    await waitFor(() => expect(openName()).toBe('First router'))
    await user.click(mark())
    await waitFor(() => expect(openName()).toBe('Second router'))
    await user.click(mark())
    await waitFor(() => expect(screen.queryByRole('article')).toBeNull())
  })
})
