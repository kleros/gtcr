import React from 'react'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from 'test/render'

const read = vi.hoisted(() => ({
  /** The connected wallet, for "Your case". */
  account: undefined as string | undefined,
  request: vi.fn(),
}))
vi.mock('wagmi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('wagmi')>()),
  useAccount: () => ({ address: read.account, isConnected: !!read.account }),
}))
vi.mock('utils/indexer-request', () => ({ request: read.request }))

import { LiveBoard, firstRulings, type RulingsView } from './board'
import type { HappeningFigures, OpenListChip } from './board-rows'
import type { DashboardCard } from './view'

const NOW = 1_795_600_000
const TAGS = `0x${'a'.repeat(40)}`
const TOKENS = `0x${'b'.repeat(40)}`
const WALLETS = `0x${'c'.repeat(40)}`
const PERIOD = 302_400
const XDAI = 10n ** 18n
const REVIEW = '/review'

const card = (
  id: string,
  registry: string,
  title: string,
  closesIn: number,
  changes: Partial<DashboardCard> = {},
): DashboardCard => ({
  id: `standard-${id}`,
  href: `/tcr/100/${registry}/0x${id.padStart(64, '0')}`,
  registry: title,
  registryAddress: registry,
  entry: {
    name: { text: `Entry ${id}` },
    address: { text: `0x00…${id.padStart(4, '0')}`, network: 'Gnosis' },
  } as DashboardCard['entry'],
  chainId: 100,
  when: 'submitted 1h ago',
  detail: '',
  tone: 'window',
  request: 'submission',
  deposit: String(30n * XDAI),
  windowStart: NOW - 3_600,
  windowEnd: NOW + closesIn,
  at: NOW - 3_600,
  ...changes,
})

const list = (
  registry: string,
  title: string,
  count: number,
): OpenListChip => ({
  key: `100:${registry}`,
  title,
  count,
  href: `/tcr/100/${registry}?submitted=true`,
})

const OPEN = [
  card('1', TAGS, 'Address Tags', 600),
  card('2', TOKENS, 'Kleros Tokens', 90_000),
  card('3', TAGS, 'Address Tags', 180_000),
]
const LISTS = [list(TAGS, 'Address Tags', 2), list(TOKENS, 'Kleros Tokens', 1)]
const FIGURES: HappeningFigures = {
  inWindow: 3,
  pastWindow: 0,
  inWindowDeposits: { 100: 90n * XDAI },
  windowsKnown: true,
  unchallenged: 3,
  unchallengedCapped: false,
  inCourt: 0,
  inCourtCapped: false,
}
const PRICES = {
  '100:native': {
    usd: 0.99,
    updatedAt: NOW,
    staleAfter: NOW + 86_400,
    pair: 'DAI / USD',
  },
}
const RULINGS: RulingsView = {
  cards: [],
  pending: new Set(),
  total: 0,
  capped: false,
  partial: false,
}

type Props = React.ComponentProps<typeof LiveBoard>
const element = (props: Partial<Props> = {}) => (
  <LiveBoard
    open={OPEN}
    openLists={LISTS}
    live={[]}
    rulings={RULINGS}
    figures={FIGURES}
    prices={PRICES}
    pricesSettled
    periods={{ 100: { [TAGS]: PERIOD, [TOKENS]: PERIOD, [WALLETS]: PERIOD } }}
    checking={false}
    now={NOW}
    reviewHref={REVIEW}
    {...props}
  />
)
const board = (props?: Partial<Props>) => renderWithProviders(element(props))

const queue = () => screen.getByRole('region', { name: 'Open to challenge' })
const rows = (panel: HTMLElement) => {
  const drawn = within(panel).queryByRole('list', { name: /^Requests/ })
  return drawn ? within(drawn).getAllByRole('link') : []
}
const chips = () =>
  within(screen.getByRole('group', { name: "Show one list's requests" }))

afterEach(() => {
  read.account = undefined
  read.request.mockReset()
})

describe('the queue', () => {
  it('leads each row with the entry, its bounty and when it came', () => {
    board()
    const [first, second] = rows(queue())
    expect(first).toHaveAttribute('href', OPEN[0].href)
    expect(first).toHaveTextContent(
      'Entry 1Gnosis · 0x00…0001 · Address TagsBounty 30 xDAI1h ago',
    )
    expect(second).toHaveTextContent('1h ago')
    // The deadline is a word away, on the ring beside the age.
    expect(first).not.toHaveTextContent('left')
    // The two columns' heads are for the eye: each row says them itself.
    expect(within(first).getByText('Bounty')).toBeInTheDocument()
  })

  it('says a removal is one', () => {
    board({
      open: [
        card('1', TAGS, 'Address Tags', 600, { request: 'removal' }),
        OPEN[1],
      ],
    })
    const [first, second] = rows(queue())
    expect(first).toHaveTextContent('Removal')
    expect(second).not.toHaveTextContent('Removal')
  })

  it('shows one list, and leads on to reviewing it', async () => {
    const user = userEvent.setup()
    board()
    const all = chips().getByRole('button', { name: 'All 3' })
    expect(all).toHaveAttribute('aria-pressed', 'true')
    expect(rows(queue())).toHaveLength(3)
    expect(
      within(queue()).getByRole('link', { name: 'Review them' }),
    ).toHaveAttribute('href', REVIEW)

    const tags = chips().getByRole('button', { name: /Address Tags 2/ })
    await user.click(tags)
    expect(tags).toHaveAttribute('aria-pressed', 'true')
    expect(rows(queue()).map((row) => row.getAttribute('href'))).toEqual([
      OPEN[0].href,
      OPEN[2].href,
    ])
    expect(
      within(queue()).getByRole('link', { name: 'Review them' }),
    ).toHaveAttribute('href', `/review?list=100%3A${TAGS}`)
    expect(
      within(queue()).getByRole('link', { name: 'See them on the list' }),
    ).toHaveAttribute('href', LISTS[0].href)

    await user.click(all)
    expect(rows(queue())).toHaveLength(3)
  })

  it('reads a list whose requests are older than the ones it loaded', async () => {
    const user = userEvent.setup()
    read.request.mockResolvedValue({
      LRequest: [
        [1, NOW - 1_000],
        [2, NOW - 2_000],
        // Past its period: nobody can challenge it any more.
        [3, NOW - PERIOD - 1],
      ].map(([n, submissionTime]) => ({
        id: `${n}@${WALLETS}-0`,
        chainId: 100,
        registry_id: WALLETS,
        requestType: 'RegistrationRequested',
        deposit: '1',
        submissionTime,
        item: {
          itemID: `0x${String(n).padStart(64, '0')}`,
          props: [
            {
              label: 'Name',
              value: `Wallet ${n}`,
              itemType: 'text',
              isIdentifier: true,
            },
          ],
        },
      })),
    })
    board({
      openLists: [...LISTS, list(WALLETS, 'Wallets', 2)],
      figures: { ...FIGURES, inWindow: 5, unchallenged: 5 },
    })
    expect(read.request).not.toHaveBeenCalled()
    await user.click(chips().getByRole('button', { name: /Wallets 2/ }))
    await waitFor(() => expect(rows(queue())).toHaveLength(2))
    // Newest first, whatever order they were read in.
    expect(rows(queue())[0]).toHaveTextContent('Wallet 1')
    expect(rows(queue())[1]).toHaveTextContent('Wallet 2')
  })

  it('says when those did not load, and where they are', async () => {
    const user = userEvent.setup()
    read.request.mockRejectedValue(new Error('429'))
    board({ openLists: [...LISTS, list(WALLETS, 'Wallets', 2)] })
    await user.click(chips().getByRole('button', { name: /Wallets 2/ }))
    expect(
      await screen.findByText(
        'These requests did not load. The list’s own page has them.',
      ),
    ).toBeInTheDocument()
  })

  it('drops a choice its chips no longer offer', async () => {
    const user = userEvent.setup()
    const { rerender } = board()
    await user.click(chips().getByRole('button', { name: /Kleros Tokens 1/ }))
    expect(rows(queue())).toHaveLength(1)
    // Its last request closes: one list is left, and no chips.
    rerender(
      element({
        open: [OPEN[0], OPEN[2]],
        openLists: [LISTS[0]],
        figures: { ...FIGURES, inWindow: 2, unchallenged: 2 },
      }),
    )
    expect(
      screen.queryByRole('group', { name: "Show one list's requests" }),
    ).not.toBeInTheDocument()
    expect(rows(queue())).toHaveLength(2)
  })

  it('says what the open entries are worth, for every list or the picked one', async () => {
    const user = userEvent.setup()
    board({
      openLists: [{ ...LISTS[0], deposits: 60n * XDAI }, LISTS[1]],
      figures: { ...FIGURES, inWindowDeposits: { 100: 10_840n * XDAI } },
    })
    expect(queue()).toHaveTextContent('≈$10,732up for grabs')
    await user.click(chips().getByRole('button', { name: /Address Tags 2/ }))
    expect(queue()).toHaveTextContent('≈$59.40up for grabs')
  })

  it('shows the coins with no price, a bound when capped, and nothing unknown', () => {
    const { rerender } = board({ prices: {} })
    expect(queue()).toHaveTextContent('90 xDAIup for grabs')
    rerender(element({ figures: { ...FIGURES, unchallengedCapped: true } }))
    expect(queue()).toHaveTextContent('≈$89.10+up for grabs')
    rerender(element({ pricesSettled: false }))
    expect(queue()).not.toHaveTextContent('up for grabs')
    rerender(element({ figures: { ...FIGURES, windowsKnown: false } }))
    expect(
      screen.getByRole('region', { name: 'Unchallenged requests' }),
    ).not.toHaveTextContent('up for grabs')
  })

  it('says its total once: in the chips, or beside the title', () => {
    const { unmount } = board()
    expect(within(queue()).getAllByText('3')).toHaveLength(1)
    unmount()
    board({ openLists: [list(TAGS, 'Address Tags', 3)] })
    expect(
      screen.queryByRole('group', { name: "Show one list's requests" }),
    ).not.toBeInTheDocument()
    expect(within(queue()).getAllByText('3')).toHaveLength(1)
  })

  it('claims no deadline while the challenge periods are not known', () => {
    board({
      open: OPEN.map((open) => ({ ...open, windowEnd: undefined })),
      checking: true,
      figures: { ...FIGURES, windowsKnown: false },
    })
    expect(
      screen.queryByRole('region', { name: 'Open to challenge' }),
    ).not.toBeInTheDocument()
    const panel = screen.getByRole('region', { name: 'Unchallenged requests' })
    expect(within(panel).getByRole('status')).toHaveTextContent(
      'Checking challenge periods…',
    )
    expect(rows(panel)[0]).toHaveTextContent('1h ago')
    expect(panel).not.toHaveTextContent('left')
  })

  it('names the chain that did not answer', () => {
    board({
      open: [],
      openLists: [],
      figures: { ...FIGURES, inWindow: 0, unchallenged: 0 },
      unloaded: 'Gnosis',
    })
    expect(queue()).toHaveTextContent('Gnosis requests did not load.')
    expect(screen.getByRole('region', { name: 'In court' })).toHaveTextContent(
      'Gnosis disputes did not load.',
    )
    // A count of nothing would read as "none".
    expect(within(queue()).queryByText('0')).not.toBeInTheDocument()
  })

  it('leaves the page to the court when nothing is open', () => {
    board({
      open: [],
      openLists: [],
      figures: {
        ...FIGURES,
        inWindow: 0,
        unchallenged: 0,
        inWindowDeposits: {},
      },
    })
    expect(
      screen.queryByRole('region', { name: 'Open to challenge' }),
    ).not.toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'In court' })).toHaveTextContent(
      'No case is open right now.',
    )
  })
})

describe('the court', () => {
  const PARTY = `0x${'d'.repeat(40)}`
  const dispute = (n: number, parties: string[] = []) =>
    card(String(n), TAGS, 'Address Tags', 0, {
      detail: 'Dispute',
      detailId: `#${n}`,
      tone: 'contested',
      at: NOW - 2 * 86_400,
      parties,
    })
  const court = () => screen.getByRole('region', { name: 'In court' })
  const cases = () =>
    within(
      within(court()).getByRole('list', {
        name: 'Cases in court, newest first',
      }),
    ).getAllByRole('link')

  it('puts a connected party’s own case first, and says so', () => {
    const live = [
      dispute(11, [`0x${'e'.repeat(40)}`, `0x${'f'.repeat(40)}`]),
      dispute(12, [`0x${'e'.repeat(40)}`, PARTY]),
    ]
    const { unmount } = board({ live })
    expect(cases()[0]).toHaveTextContent('Case #11')
    expect(screen.queryByText('Your case')).not.toBeInTheDocument()
    unmount()

    // Whatever the case the wallet writes its address in.
    read.account = PARTY.toUpperCase().replace('0X', '0x')
    board({ live })
    expect(cases()[0]).toHaveTextContent('Case #12')
    expect(cases()[0]).toHaveTextContent('Your case')
    expect(cases()[1]).not.toHaveTextContent('Your case')
  })

  it('shows four cases, and the rest when asked', async () => {
    const user = userEvent.setup()
    board({ live: [1, 2, 3, 4, 5, 6].map((n) => dispute(n)) })
    expect(cases()).toHaveLength(4)
    const more = within(court()).getByRole('button', {
      name: '2 more in court',
    })
    expect(more).toHaveAttribute('aria-expanded', 'false')
    await user.click(more)
    expect(cases()).toHaveLength(6)
    await user.click(
      within(court()).getByRole('button', { name: 'Show fewer' }),
    )
    expect(cases()).toHaveLength(4)
  })

  it('fills the room of the cases it does not have with rulings', () => {
    expect([0, 1, 4, 9].map(firstRulings)).toEqual([8, 7, 4, 4])
  })

  it('tells each ruling, what it paid, and where the count stops', () => {
    const onMore = vi.fn()
    board({
      rulings: {
        ...RULINGS,
        cards: [
          card('7', TAGS, 'Address Tags', 0, {
            detail: 'Rejected',
            tone: 'off',
            bounty: '30 xDAI',
          }),
          card('8', TAGS, 'Address Tags', 0, {
            detail: 'Registered',
            tone: 'registered',
          }),
        ],
        pending: new Set(['standard-8']),
        total: 412,
        capped: true,
        onMore,
      },
    })
    const rulings = within(
      within(court()).getByRole('list', { name: 'Rulings, newest first' }),
    ).getAllByRole('link')
    expect(rulings[0]).toHaveTextContent('Rejected')
    expect(rulings[0]).toHaveTextContent('30 xDAI bounty won')
    // Its entry is still being read: no name is made up in the meantime.
    expect(rulings[1]).not.toHaveTextContent('did not load')
    expect(court()).toHaveTextContent('412+ so far')
    expect(within(court()).getByRole('status')).toHaveTextContent('2 of 412+')
  })

  it('does not call rulings that did not load "none"', () => {
    board({ rulings: { ...RULINGS, partial: true } })
    expect(court()).toHaveTextContent('The rulings did not load.')
    expect(court()).not.toHaveTextContent('0 so far')
  })
})

describe('under the board', () => {
  it('gives the PNK paid in rewards, and where another list can ask', () => {
    board({
      rewards: {
        total: (13_681_495n * XDAI).toString(),
        curators: 101,
        from: '2022-04',
        through: '2026-10',
        chainIds: [100],
        latest: { period: '2026-10', chainId: 100, lists: {} },
      },
    })
    const paid = screen.getByRole('link', {
      name: /13\.7M PNK paid in rewards to 101 curators/,
    })
    expect(paid).toHaveAttribute('href', 'https://rewards.kleros.io/curate')
    expect(paid).toHaveAttribute('target', '_blank')
    expect(
      screen.getByRole('link', { name: /Rewards on your list\? Ask Kleros/ }),
    ).toHaveAttribute('href', 'https://t.me/KlerosCurate')
  })
})
