import React from 'react'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ItemTypes } from '@kleros/gtcr-encoder'
import { renderWithProviders } from 'test/render'
import { EntryList, type EntryRow } from './entry-list'
import type { V2Field } from './v2'

const NOW = 1_798_000_000
const ADDRESS = '0x99A0C6e6B1f1aB2C3d4E5F60718293A4b5C686fC'
const HASH = 'f8da03dd7fd7fb1158c79a5d48b43f9846b98984'

const field = (
  label: string,
  value: string | undefined,
  type: string = ItemTypes.TEXT,
): V2Field => ({ label, value, type, isIdentifier: true }) as V2Field

const entry = (fields: V2Field[], over: Partial<EntryRow> = {}): EntryRow => ({
  id: `0x${'ab'.repeat(32)}`,
  href: '/tcr/100/0x01/0xab',
  fields,
  status: { tone: 'registered', label: 'Registered', since: 1_797_000_000 },
  ...over,
})

const TOKEN = [
  field('Address', `eip155:8453:${ADDRESS}`, ItemTypes.RICH_ADDRESS),
  field('Name', 'USD Coin'),
  field('Symbol', 'USDC'),
]
const MODULE = [
  field(
    'Github Repository URL',
    'https://github.com/kleros/atq-module.git',
    ItemTypes.LINK,
  ),
  field('Commit hash', HASH),
  field('EVM Chain ID', '43114', ItemTypes.NUMBER),
]

const show = (
  entries: EntryRow[],
  {
    phone = false,
    layout = 'table',
  }: { phone?: boolean; layout?: 'table' | 'cards' } = {},
) => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: phone && query.includes('max-width: 720px'),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
  return renderWithProviders(
    <EntryList
      layout={layout}
      entries={entries}
      columns={entries[0].fields}
      now={NOW}
      itemName="token"
      itemNamePlural="tokens"
    />,
    { route: '/tcr/100/0x01' },
  )
}

const headings = () =>
  screen.getAllByRole('columnheader').map((cell) => cell.textContent)

describe('EntryList: the table', () => {
  beforeEach(() => vi.clearAllMocks())

  it('leads with the name, though the list puts an address first', () => {
    show([entry(TOKEN)])
    expect(headings()).toEqual(['Name', 'Status', 'Address', 'Symbol', 'Open'])
    const [, row] = screen.getAllByRole('row')
    expect(within(row).getAllByRole('cell')[0]).toHaveTextContent('USD Coin')
    expect(
      screen.getByRole('link', { name: 'Open token: USD Coin' }),
    ).toHaveAttribute('href', '/tcr/100/0x01/0xab')
  })

  it('says when a settled entry got its status', () => {
    show([entry(TOKEN)])
    expect(screen.getByText('Registered').parentElement).toHaveTextContent(
      /Registered · 11 Dec 2026/,
    )
  })

  it('names the network of a chain id, and shortens a commit hash with its copy', () => {
    show([entry(MODULE)])
    const [, row] = screen.getAllByRole('row')
    expect(row).toHaveTextContent('Avalanche43114')
    expect(row).not.toHaveTextContent(HASH)
    expect(
      within(row).getByRole('button', { name: 'Copy Commit hash' }),
    ).toBeInTheDocument()
  })

  it('covers a hidden entry until it is asked for, naming nothing', async () => {
    const onReveal = vi.fn()
    show([entry(TOKEN, { hidden: true, onReveal })])
    expect(screen.queryByText('USD Coin')).toBeNull()
    expect(
      screen.getByRole('link', { name: 'Open hidden token' }),
    ).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Show entry' }))
    expect(onReveal).toHaveBeenCalledTimes(1)
  })

  it('names an entry it cannot read by its id, and says why', () => {
    show([entry(TOKEN, { problem: 'This entry’s file could not be read.' })])
    expect(
      screen.getByText('This entry’s file could not be read.'),
    ).toBeVisible()
    expect(
      screen.getByRole('link', { name: 'Open token: 0xabab…abab' }),
    ).toBeInTheDocument()
  })
})

describe('EntryList: a phone’s rows', () => {
  it('says the name, the address with its network, and the status', () => {
    show([entry(TOKEN)], { phone: true })
    expect(screen.queryByRole('table')).toBeNull()
    const row = screen.getByRole('listitem')
    expect(row).toHaveTextContent(/USD Coin/)
    expect(row).toHaveTextContent('Base · 0x99A0…86fC')
    expect(row).toHaveTextContent('Registered11 Dec 2026')
    expect(within(row).getByRole('link')).toHaveAccessibleName(
      /^Open token: USD Coin/,
    )
  })

  it('leaves out of a countdown what its label says', () => {
    const status = {
      tone: 'window' as const,
      label: 'Submitted',
      deadline: NOW + 3 * 86_400 + 8 * 3600,
      deadlineVerb: 'to challenge',
    }
    const { unmount } = show([entry(TOKEN, { status })], { phone: true })
    expect(screen.getByText('3d 8h left')).toBeVisible()
    unmount()
    show([entry(TOKEN, { status })])
    expect(screen.getByText('· 3d 8h to challenge')).toBeVisible()
  })

  it('names a repository as GitHub does, without its link again under it', () => {
    show([entry(MODULE)], { phone: true })
    const row = screen.getByRole('listitem')
    expect(row).toHaveTextContent('kleros/atq-module')
    expect(row).not.toHaveTextContent('github.com')
    expect(row).toHaveTextContent('f8da03…8984 · Avalanche')
  })
})

describe('EntryList: cards', () => {
  it('never titles a card with a commit hash', () => {
    show([entry(MODULE)], { layout: 'cards' })
    const card = screen.getByRole('article')
    expect(
      within(card).getByRole('link', { name: /^Open token: https:/ }),
    ).toBeInTheDocument()
    expect(card).toHaveTextContent('Avalanche43114')
    expect(card).not.toHaveTextContent(HASH)
  })
})
