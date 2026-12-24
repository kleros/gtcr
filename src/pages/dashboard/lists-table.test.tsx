import React from 'react'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderWithProviders } from 'test/render'
import { ListsTable } from './lists-table'
import type { DashboardRegistry } from './types'

const address = (n: number) => `0x${String(n).padStart(40, '0')}`

const registry = (
  n: number,
  title: string,
  changes: Partial<DashboardRegistry> = {},
) =>
  ({
    id: `100-${address(n)}`,
    chainId: 100,
    address: address(n),
    title,
    logoURI: undefined,
    trustStatus: 'unverified',
    kind: 'light',
    registeredCount: 100 * n,
    pendingCount: 9,
    disputeCount: 0,
    activityCount: 100 * n,
    ...changes,
  }) as unknown as DashboardRegistry

const LISTS = [
  registry(1, 'Address Tags', {
    trustStatus: 'verified',
    verifiedAt: 1_700_000_000,
  }),
  registry(2, 'Kleros Tokens', {
    trustStatus: 'verified',
    verifiedAt: 1_750_000_000,
    disputeCount: 3,
  }),
  registry(3, 'Somebody’s list'),
  registry(4, 'A Stake list', { kind: 'permanent' }),
]

const table = (props: Partial<React.ComponentProps<typeof ListsTable>> = {}) =>
  renderWithProviders(
    <ListsTable
      lists={LISTS}
      open={new Map([[`100:${address(1)}`, 84]])}
      loading={false}
      browseHref={(params) => `/browse?${params}`}
      {...props}
    />,
  )
const row = (name: RegExp) =>
  within(screen.getByRole('table')).getByRole('row', { name })
const cells = (name: RegExp) =>
  within(row(name))
    .getAllByRole('cell')
    .map((cell) => cell.textContent)

describe('ListsTable', () => {
  it('counts as open what the board does, not every pending request', () => {
    table()
    expect(cells(/Address Tags/)[3]).toBe('84')
    expect(cells(/Kleros Tokens/)[3]).toBe('0')
    expect(cells(/Kleros Tokens/)[4]).toBe('3')
  })

  it('counts the pending requests while the periods are not known', () => {
    table({ open: undefined })
    expect(cells(/Somebody/)[3]).toBe('9')
  })

  it('gives a Stake list no count: it is always open', () => {
    table()
    expect(row(/A Stake list/)).toHaveTextContent(
      'open to challenge at any time',
    )
  })

  it('reads as the verified lists, newest first', async () => {
    const user = userEvent.setup()
    table()
    expect(screen.getByRole('link', { name: 'All 4' })).toHaveAttribute(
      'href',
      '/browse?trust=all&sort=activity',
    )
    await user.click(screen.getByRole('radio', { name: 'Kleros Verified' }))
    const names = within(screen.getByRole('table'))
      .getAllByRole('link')
      .map((link) => link.textContent)
    expect(names).toEqual(['Kleros Tokens', 'Address Tags'])
    expect(screen.getByRole('link', { name: 'All verified' })).toHaveAttribute(
      'href',
      '/browse?trust=verified',
    )
  })

  it('names the chain that did not answer, and counts no total', () => {
    table({ missing: 'Gnosis' })
    expect(screen.getByRole('table')).toHaveTextContent(
      'Gnosis lists did not load',
    )
    expect(screen.getByRole('link', { name: 'All lists' })).toBeInTheDocument()
  })
})
