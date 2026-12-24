import React from 'react'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from 'test/render'
import SiteSearchDialog from './site-search-dialog'

/*
 * Enter in the search field. Fortunato pasted USDT's address and pressed
 * Enter: the profile row, then first and the only result before the
 * entries were read, opened an empty profile. Enter now opens the first
 * list, else the first entry, else the profile, once the results are in.
 */

const USDT = '0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9'
const LIST = '0x70533554fe5c17caf77fe530f77eab933b92af60'

const { fetchEntries, registries } = vi.hoisted(() => ({
  fetchEntries: vi.fn(),
  registries: [] as unknown[],
}))

vi.mock('contexts/graphql-batcher', () => ({
  useGraphqlBatcher: () => ({ graphqlBatcher: { fetch: fetchEntries } }),
}))
vi.mock('pages/dashboard/data', () => ({
  fetchDashboardData: async () => ({ registries }),
  fetchTestnetDashboardData: async () => ({ registries: [] }),
}))
vi.mock('pages/dashboard/saved-load', () => ({
  useSavedLoadsReady: () => true,
}))
vi.mock('pages/browse/avatar', () => ({ Avatar: () => null }))

const standardHit = {
  itemID: '0xentry',
  status: 'Registered',
  disputed: false,
  chainId: 100,
  registry_id: LIST,
  props: [
    {
      label: 'Name',
      value: 'Tether USD',
      isIdentifier: true,
      itemType: 'text',
    },
    {
      label: 'Address',
      value: `eip155:100:${USDT}`,
      isIdentifier: true,
      itemType: 'rich address',
    },
  ],
}

/** Answers the entry reads: Standard hits, and no Stake entry. */
const answer = (hits: unknown[]) =>
  fetchEntries.mockImplementation(async ({ isPermanent }) =>
    isPermanent ? { items: [] } : { LItem: hits },
  )

const Where = () => <output aria-label="Where">{useLocation().pathname}</output>

/**
 * Opens the dialog and waits for it to focus its field, as it does a
 * moment after opening: a test that types sooner has that focus land in
 * the middle of it.
 */
const search = async () => {
  renderWithProviders(
    <Routes>
      <Route
        path="*"
        element={
          <>
            <SiteSearchDialog open onClose={() => undefined} />
            <Where />
          </>
        }
      />
    </Routes>,
  )
  await waitFor(() => expect(field()).toHaveFocus())
}

const field = () =>
  screen.getByRole('textbox', {
    name: 'Search tokens, addresses, domains, lists',
  })
const where = () => screen.getByLabelText('Where').textContent

beforeEach(() => {
  fetchEntries.mockReset()
  registries.length = 0
})

describe('SiteSearchDialog: Enter', () => {
  it('opens the entry of a pasted address, even pressed at once', async () => {
    answer([standardHit])
    await search()
    await userEvent.paste(USDT)
    await userEvent.keyboard('{Enter}')

    await waitFor(() => expect(where()).toBe(`/tcr/100/${LIST}/0xentry`))
  })

  it('lists the profile after the entries, and lights the row Enter opens', async () => {
    answer([standardHit])
    await search()
    await userEvent.paste(USDT)

    const entry = await screen.findByRole('link', { name: /Tether USD/ })
    const profile = screen.getByRole('link', { name: /What the lists say/ })
    expect(
      entry.compareDocumentPosition(profile) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(entry).toHaveAttribute('data-enter')
    expect(profile).not.toHaveAttribute('data-enter')
  })

  it('opens the profile of an address no list holds', async () => {
    answer([])
    await search()
    await userEvent.paste(USDT)
    await userEvent.keyboard('{Enter}')

    await waitFor(() => expect(where()).toBe(`/address/${USDT}`))
  })

  it('says an entry it did not find may still be listed', async () => {
    answer([])
    await search()
    await userEvent.paste(USDT)

    expect(
      await screen.findByText(/No entry on any list matches/),
    ).toHaveTextContent('Some listed entries can be missing from search.')
  })

  it('opens nothing when the entries could not be read', async () => {
    fetchEntries.mockRejectedValue(new Error('down'))
    await search()
    await userEvent.paste(USDT)
    await userEvent.keyboard('{Enter}')

    await screen.findByText(/Entries could not be searched/, undefined, {
      timeout: 3000,
    })
    expect(where()).toBe('/')
  })

  it('forgets an early Enter once the term changes', async () => {
    // Each read answers with the entry after a moment, so the early Enter
    // is still waiting when the term changes.
    fetchEntries.mockImplementation(
      ({ isPermanent }) =>
        new Promise((resolve) => {
          setTimeout(
            () =>
              resolve(isPermanent ? { items: [] } : { LItem: [standardHit] }),
            200,
          )
        }),
    )
    await search()
    await userEvent.paste(USDT)
    await userEvent.keyboard('{Enter}')
    await userEvent.keyboard(' tether')

    // The new term's entries come in, and nothing opens on its own.
    await screen.findByRole('link', { name: /Tether USD/ }, { timeout: 3000 })
    await new Promise((resolve) => setTimeout(resolve, 300))
    expect(where()).toBe('/')
  })

  it('opens a list at once, without waiting for the entries', async () => {
    registries.push({
      id: `100:${LIST}`,
      address: LIST,
      chainId: 100,
      kind: 'standard',
      title: 'Kleros Tokens',
      itemCount: 7346,
      activeCount: 0,
      pendingCount: 0,
      disputeCount: 0,
      trustStatus: 'verified',
    })
    // The entries never answer.
    fetchEntries.mockImplementation(() => new Promise(() => undefined))
    await search()
    await userEvent.paste('tokens')
    // The list matches as soon as the names are in; the entries still wait.
    expect(
      await screen.findByRole('link', { name: /Kleros Tokens/ }),
    ).toHaveAttribute('data-enter')
    await userEvent.keyboard('{Enter}')

    await waitFor(() => expect(where()).toBe(`/tcr/100/${LIST}`))
  })

  it('drops an early Enter when the arrows move off the field', async () => {
    fetchEntries.mockImplementation(
      ({ isPermanent }) =>
        new Promise((resolve) => {
          setTimeout(
            () =>
              resolve(isPermanent ? { items: [] } : { LItem: [standardHit] }),
            200,
          )
        }),
    )
    await search()
    await userEvent.paste(USDT)
    await userEvent.keyboard('{Enter}')
    // The profile row is there at once; the reader moves to it.
    await userEvent.keyboard('{ArrowDown}')
    expect(
      screen.getByRole('link', { name: /What the lists say/ }),
    ).toHaveFocus()

    await screen.findByRole('link', { name: /Tether USD/ }, { timeout: 3000 })
    await new Promise((resolve) => setTimeout(resolve, 300))
    expect(where()).toBe('/')
  })

  it('never sends an address to its profile when the Stake lists could not be read', async () => {
    fetchEntries.mockImplementation(async ({ isPermanent }) => {
      if (isPermanent) throw new Error('Stake indexer down')
      return { LItem: [] }
    })
    await search()
    await userEvent.paste(USDT)
    await userEvent.keyboard('{Enter}')

    await screen.findByText('Stake lists could not be searched right now.')
    await new Promise((resolve) => setTimeout(resolve, 300))
    expect(where()).toBe('/')
    expect(
      screen.getByRole('link', { name: /What the lists say/ }),
    ).not.toHaveAttribute('data-enter')
  })

  it('lets an Enter that ends an input method composition only commit it', async () => {
    answer([standardHit])
    await search()
    await userEvent.paste(USDT)
    await screen.findByRole('link', { name: /Tether USD/ })
    fireEvent.keyDown(field(), { key: 'Enter', isComposing: true })
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(where()).toBe('/')
  })
})
