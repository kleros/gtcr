import React from 'react'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from 'test/render'
import type { EntryLine } from 'utils/entry-name'
import type {
  AddressProfileData,
  AddressStats,
  GovernanceScan,
  HistorySearch,
  ProfileActivity,
} from './data'
import type { CurateJury } from './jury'

const read = vi.hoisted(() => ({
  account: undefined as string | undefined,
  profile: vi.fn(),
  governed: vi.fn(),
  jury: vi.fn(),
  search: vi.fn(),
  lines: vi.fn(),
  listed: vi.fn(),
}))
vi.mock('config/wagmi', () => ({ wagmiConfig: {} }))
vi.mock('wagmi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('wagmi')>()),
  useAccount: () => ({ address: read.account, isConnected: !!read.account }),
}))
vi.mock('./data', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./data')>()),
  fetchAddressProfileData: read.profile,
  fetchGovernedRegistries: read.governed,
  searchHistory: read.search,
  readEntryLines: read.lines,
}))
vi.mock('hooks/use-entry-checks', async (importOriginal) => ({
  ...(await importOriginal<typeof import('hooks/use-entry-checks')>()),
  useRelatedEntries: read.listed,
}))
vi.mock('./jury', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./jury')>()),
  fetchCurateJury: read.jury,
}))
vi.mock('./governance', () => ({
  GovernancePanel: ({ registries }: { registries: { title: string }[] }) => (
    <p>Governs {registries.map(({ title }) => title).join(', ')}</p>
  ),
}))
vi.mock('pages/dashboard/data', async (importOriginal) => ({
  ...(await importOriginal<typeof import('pages/dashboard/data')>()),
  fetchDashboardData: async () => ({ registries: [] }),
  fetchTestnetDashboardData: async () => ({ registries: [] }),
}))
vi.mock('pages/dashboard/saved-load', () => ({
  seedSavedLoads: async () => undefined,
}))
vi.mock('components/curate/registry-shared-verified', async (original) => ({
  ...(await original<
    typeof import('components/curate/registry-shared-verified')
  >()),
  readVerifiedSets: async () => new Map(),
  withVerified: (registries: unknown[]) => registries,
}))
vi.mock('pages/review/data', async (importOriginal) => ({
  ...(await importOriginal<typeof import('pages/review/data')>()),
  useListPeriods: () => ({ data: undefined }),
}))

import AddressPage from '.'
import { buildBadges, emptyStats } from './data'

const ME = '0x03f28fd8e91e5c821cc7aa4da3fed7c4de0102aa'
const TOKENS = '0x00000000000000000000000000000000000000aa'
const TAGS = '0x00000000000000000000000000000000000000bb'
const NOW = Math.floor(Date.now() / 1000)

const LISTED_NOWHERE = { data: [], isLoading: false, isError: false }

let serial = 0
const action = (overrides: Partial<ProfileActivity> = {}): ProfileActivity => {
  serial += 1
  return {
    id: `profile-standard-100-${serial}`,
    chainId: 100,
    registryAddress: TOKENS,
    registryTitle: 'Kleros Tokens',
    registryKind: 'standard',
    itemID: `0x${String(serial).padStart(64, '0')}`,
    actor: ME,
    kind: 'submission',
    asked: 'submission',
    challenged: false,
    status: 'Submitted',
    resolved: true,
    timestamp: NOW - serial * 3_600,
    href: `/tcr/100/${TOKENS}/0x${serial}`,
    entry: { name: { text: `Token ${serial}` }, fields: [] },
    ...overrides,
  }
}
const removal = (overrides: Partial<ProfileActivity> = {}) =>
  action({ kind: 'removal', asked: 'removal', ...overrides })

const profileOf = (
  activities: ProfileActivity[],
  overrides: Partial<AddressProfileData> = {},
): AddressProfileData => {
  const count = (list: ProfileActivity[]): AddressStats => ({
    ...emptyStats(),
    submissions: list.filter((one) => one.asked === 'submission').length,
    removals: list.filter((one) => one.asked === 'removal').length,
    challenges: list.filter((one) => one.challenged).length,
    activity: list.length,
  })
  const chainBreakdown = Object.fromEntries(
    [1, 100, 11155111].map((id) => [
      id,
      count(activities.filter((one) => one.chainId === id)),
    ]),
  )
  return {
    address: ME,
    generatedAt: Date.now(),
    stats: count(activities),
    badges: buildBadges(count(activities)),
    activities,
    chainBreakdown,
    cappedChains: [],
    failedChains: [],
    ...overrides,
  }
}
const NO_JURY: CurateJury = {
  chains: {
    1: { seats: 0, cases: 0, votes: 0, voting: 0, capped: false },
    100: { seats: 0, cases: 0, votes: 0, voting: 0, capped: false },
  },
  unreadChains: [],
}
const GOVERNS_NONE: GovernanceScan = { registries: [], unreadChains: [] }

beforeEach(() => {
  serial = 0
  read.listed.mockReturnValue(LISTED_NOWHERE)
  read.account = undefined
  read.governed.mockResolvedValue(GOVERNS_NONE)
  read.jury.mockResolvedValue(NO_JURY)
  read.lines.mockResolvedValue(new Map<string, EntryLine>())
  read.search.mockResolvedValue({
    ids: new Set(),
    capped: [],
    failed: [],
  } satisfies HistorySearch)
})

const Where = () => <output data-testid="where">{useLocation().search}</output>
const open = (search = '', address = ME) =>
  renderWithProviders(
    <>
      <Routes>
        <Route path="/address/:address" element={<AddressPage />} />
      </Routes>
      <Where />
    </>,
    { route: `/address/${address}${search}` },
  )
const where = () => screen.getByTestId('where').textContent
const rows = async () =>
  within(await screen.findByRole('table', { name: 'Actions' }))
    .getAllByRole('row')
    .slice(1)
const tabs = async () =>
  within(await screen.findByRole('navigation', { name: 'Activity' }))
    .getAllByRole('link')
    .map(({ textContent }) => textContent)

describe('a profile', () => {
  it('has a tab for each thing the address did, counted, and its lists', async () => {
    read.profile.mockResolvedValue(profileOf([action(), action(), removal()]))
    read.governed.mockResolvedValue({
      registries: [{ chainId: 100, address: TAGS, title: 'Address Tags' }],
      unreadChains: [],
    })
    open()
    await waitFor(async () =>
      expect(await tabs()).toEqual([
        'All actions3',
        'Submissions2',
        'Removals1',
        'Governed lists1',
      ]),
    )
    expect(await rows()).toHaveLength(3)
    await userEvent.click(screen.getByRole('link', { name: /^Governed lists/ }))
    expect(where()).toBe('?tab=governed')
    expect(screen.getByText('Governs Address Tags')).toBeVisible()
    expect(screen.queryByRole('table', { name: 'Actions' })).toBeNull()
    await userEvent.click(screen.getByRole('link', { name: /^Removals/ }))
    expect(where()).toBe('?show=removal')
    expect(await rows()).toHaveLength(1)
  })

  it('leaves out “All actions” where one kind is all of them', async () => {
    read.profile.mockResolvedValue(profileOf([action(), action()]))
    open()
    expect(await tabs()).toEqual(['Submissions2'])
  })

  it('opens the entries a count stands for', async () => {
    read.profile.mockResolvedValue(
      profileOf([
        action(),
        action({ disputed: true, disputeOutcome: 'Reject' }),
        removal(),
      ]),
    )
    open('?q=token')
    await userEvent.click(
      await screen.findByRole('link', { name: '1 rejected' }),
    )
    // The count is of everything, so the search it was read beside goes.
    expect(where()).toBe('?show=submission&status=no')
    const [only, ...more] = await rows()
    expect(more).toEqual([])
    expect(only).toHaveTextContent('Token 2')
  })

  it('still opens an old link to the challenged ones, as a status', async () => {
    read.profile.mockResolvedValue(
      profileOf([
        action(),
        action({ disputed: true, disputeOutcome: 'Accept' }),
      ]),
    )
    open('?show=disputed')
    expect(await rows()).toHaveLength(1)
    await userEvent.click(
      screen.getByRole('combobox', { name: 'Status: Was ever challenged' }),
    )
    await userEvent.click(await screen.findByRole('option', { name: /^All/ }))
    expect(where()).toBe('')
    expect(await rows()).toHaveLength(2)
  })

  it('names the entries of a later page as it opens', async () => {
    const all = Array.from({ length: 45 }, (_, index) =>
      action(index < 40 ? {} : { entry: undefined }),
    )
    read.profile.mockResolvedValue(profileOf(all))
    open()
    expect(await rows()).toHaveLength(20)
    expect(read.lines).not.toHaveBeenCalled()
    expect(screen.getByText('1–20 of 45 submissions')).toBeVisible()
    read.lines.mockImplementation(
      async (asked: ProfileActivity[]) =>
        new Map(
          asked.map((one) => [
            `100:${one.itemID}@${TOKENS}`,
            { name: { text: 'Named late' }, fields: [] },
          ]),
        ),
    )
    await userEvent.click(screen.getByRole('button', { name: /^(Page )?3$/ }))
    expect(where()).toBe('?page=3')
    expect(await screen.findAllByText('Named late')).toHaveLength(5)
    expect(read.lines.mock.lastCall?.[0]).toHaveLength(5)
  })

  it('searches the entries not read yet through the indexer', async () => {
    const hidden = action({ entry: undefined })
    read.profile.mockResolvedValue(profileOf([action(), hidden]))
    read.search.mockResolvedValue({
      ids: new Set([hidden.id]),
      capped: [],
      failed: [],
    })
    open()
    await rows()
    await userEvent.type(screen.getByRole('searchbox'), 'usdc')
    await waitFor(() => expect(read.search).toHaveBeenCalled())
    // Only a chain the address acted on is asked, and only the whole word.
    expect(read.search).toHaveBeenCalledOnce()
    expect(read.search.mock.lastCall?.slice(0, 3)).toEqual([
      ME,
      ['usdc'],
      [100],
    ])
    await waitFor(async () => expect(await rows()).toHaveLength(1))
    expect(where()).toBe('?q=usdc')
  })

  it('asks the indexer nothing where every entry was read', async () => {
    read.profile.mockResolvedValue(profileOf([action(), action()]))
    open('?q=token+2')
    expect(await rows()).toHaveLength(1)
    expect(read.search).not.toHaveBeenCalled()
  })

  it('starts again from page 1 with another filter, and keeps the chart’s range', async () => {
    read.profile.mockResolvedValue(
      profileOf([
        ...Array.from({ length: 30 }, () => action()),
        ...Array.from({ length: 5 }, () => action({ resolved: false })),
      ]),
    )
    open('?range=1y&page=2')
    expect(await rows()).toHaveLength(15)
    await userEvent.click(screen.getByRole('combobox', { name: 'Status: All' }))
    await userEvent.click(await screen.findByRole('option', { name: /^Open/ }))
    expect(where()).toBe('?range=1y&status=open')
    expect(await rows()).toHaveLength(5)
  })
})

describe('who the address is', () => {
  it('calls it a curator at once, and adds what the slower reads say', async () => {
    let answer: (jury: CurateJury) => void = () => {}
    read.jury.mockReturnValue(
      new Promise<CurateJury>((resolve) => {
        answer = resolve
      }),
    )
    read.profile.mockResolvedValue(profileOf([action()]))
    open()
    expect(await screen.findByText('Curator')).toBeVisible()
    answer({
      ...NO_JURY,
      chains: {
        ...NO_JURY.chains,
        100: { seats: 2, cases: 1, votes: 2, voting: 0, capped: false },
      },
    })
    expect(await screen.findByText('Curator and juror')).toBeVisible()
    expect(document.title).toBe('Curator · Juror 0x03f2…02aa | Kleros Curate')
  })

  it('tells the reader their own profile', async () => {
    read.account = '0x03F28fD8e91E5c821cc7Aa4DA3Fed7c4de0102aa'
    read.profile.mockResolvedValue(profileOf([action()]))
    open()
    expect(await screen.findByText('This is you')).toBeVisible()
  })

  it('says a quiet wallet did nothing, in one line', async () => {
    read.profile.mockResolvedValue(profileOf([]))
    open()
    expect(
      await screen.findByText(
        'It has not submitted, removed or challenged an entry on Ethereum or Gnosis.',
      ),
    ).toBeVisible()
    expect(screen.getByText('Not on Curate yet')).toBeVisible()
    expect(screen.queryByRole('list', { name: 'Record' })).toBeNull()
  })

  it('is about its entries when the lists name it', async () => {
    read.profile.mockResolvedValue(profileOf([]))
    read.listed.mockReturnValue({
      ...LISTED_NOWHERE,
      data: Array.from({ length: 7 }, (_, n) => ({
        key: `${n}`,
        chainId: 100,
        registry: TAGS,
        list: 'Address Tags',
        href: `/tcr/100/${TAGS}/0x${n}`,
        status: { tone: 'registered', label: 'Registered' },
        name: { text: `Tag ${n}` },
      })),
    })
    const user = userEvent.setup()
    open()
    expect(await screen.findByText('Listed on Curate')).toBeVisible()
    expect(screen.queryByText('Not on Curate yet')).toBeNull()
    expect(screen.getByText(/7 registered of 7\s+entries/)).toBeVisible()
    expect(screen.getByRole('link', { name: /Tag 0/ })).toHaveAttribute(
      'href',
      `/tcr/100/${TAGS}/0x0`,
    )
    expect(screen.queryByRole('link', { name: /Tag 6/ })).toBeNull()
    await user.click(screen.getByRole('button', { name: /Show all/ }))
    expect(screen.getByRole('link', { name: /Tag 6/ })).toBeVisible()
  })

  it('does not say it is on no list before the lists answered', async () => {
    read.profile.mockResolvedValue(profileOf([]))
    read.listed.mockReturnValue({ data: undefined, isError: true })
    open()
    await screen.findByText(/It has not submitted/)
    expect(screen.queryByText('Not on Curate yet')).toBeNull()
  })

  it('opens on the test network when that is the only one it used', async () => {
    read.profile.mockResolvedValue(profileOf([action({ chainId: 11155111 })]))
    open()
    expect(await rows()).toHaveLength(1)
  })

  it('answers a broken address with an error page', () => {
    open('', '0x1234')
    expect(
      screen.getByRole('heading', { name: 'Not an address' }),
    ).toBeVisible()
    expect(read.profile).not.toHaveBeenCalled()
  })
})

describe('a profile that could not be read', () => {
  it('is an error with a retry, never an empty record', async () => {
    read.profile.mockResolvedValueOnce(profileOf([], { failedChains: [100] }))
    read.profile.mockResolvedValue(profileOf([action()]))
    open()
    expect(
      await screen.findByText(
        'The indexer did not answer for Gnosis, so what this address did there is not known.',
      ),
    ).toBeVisible()
    // Nor does the head claim anything about it.
    expect(screen.queryByText('Not on Curate yet')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await rows()).toHaveLength(1)
  })

  it('counts at least what it read when one chain is missing', async () => {
    read.profile.mockResolvedValue(
      profileOf([action({ chainId: 1 })], { failedChains: [100] }),
    )
    open()
    expect(await tabs()).toEqual([expect.stringMatching(/^Submissions1\+/)])
    expect(
      screen.getByText(/The indexer did not answer for Gnosis, so its actions/),
    ).toBeVisible()
  })

  it('does not call an address new while a read is missing', async () => {
    read.profile.mockResolvedValue(profileOf([]))
    read.governed.mockResolvedValue({ registries: [], unreadChains: [1] })
    open()
    expect(
      await screen.findByText(/^It has not submitted, removed/),
    ).toBeVisible()
    expect(
      screen.getByText(/^Whether it governs a list could not be read/),
    ).toBeVisible()
    expect(screen.queryByText('Not on Curate yet')).toBeNull()
  })

  it('says so when its governed lists could not be read', async () => {
    read.profile.mockResolvedValue(profileOf([action()]))
    read.governed.mockResolvedValue({ registries: [], unreadChains: [100] })
    open()
    expect(
      await screen.findByText(
        'Whether it governs a list could not be read. Try again later.',
      ),
    ).toBeVisible()
  })
})
