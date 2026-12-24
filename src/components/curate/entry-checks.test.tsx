import React from 'react'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from 'test/render'
import { readContractFacts } from 'utils/contract-facts'
import { request } from 'utils/indexer-request'
import { EntryChecksSection, recordLine } from './entry-checks'

vi.mock('utils/indexer-request', () => ({ request: vi.fn() }))
vi.mock('utils/contract-facts', async (load) => ({
  ...(await load<typeof import('utils/contract-facts')>()),
  readContractFacts: vi.fn(),
}))

/*
 * What an entry's page says it checked. The one thing it must never do is
 * let a check that did not run, or found something else, look like one that
 * passed.
 */

const ADDRESS = '0x66260C69d03837016d88c9877e61e08Ef74C59F2'
const LIST = '0xee1502e29795ef6c2d60f8d7120596abe3bad990'
const PERSON = '0x03f28fd8e91e5c821cc7aa4da3fed7c4de0102aa'
const TOKEN = [
  { label: 'Address', type: 'rich address', value: `eip155:1:${ADDRESS}` },
  { label: 'Name', type: 'text', value: 'Dai' },
  { label: 'Symbol', type: 'text', value: 'DAI' },
  { label: 'Decimals', type: 'number', value: '18' },
]

const entry = (itemID: string, registry: string, name: string) => ({
  itemID,
  status: 'Registered',
  disputed: false,
  chainId: 100,
  registry_id: registry,
  registry: { title: 'Kleros Tokens' },
  props: [{ label: 'Name', value: name, isIdentifier: true, itemType: 'text' }],
})

const answers = ({
  related = [] as unknown[],
  requests = [] as unknown[],
  disputed = [] as unknown[],
} = {}) =>
  vi
    .mocked(request)
    .mockImplementation(async (_url: unknown, document: unknown) =>
      String(document).includes('SubmitterRecord')
        ? { requests, disputed }
        : { LItem: related },
    )

const checks = (
  props: Partial<React.ComponentProps<typeof EntryChecksSection>> = {},
) =>
  renderWithProviders(
    <EntryChecksSection
      fields={TOKEN}
      chainId={100}
      registry={LIST}
      itemID="0x01"
      requester={PERSON}
      {...props}
    />,
  )

const row = async (name: string) =>
  (await screen.findByText(name, { selector: 'dt' })).parentElement!

beforeEach(() => {
  answers()
  vi.mocked(readContractFacts).mockResolvedValue({
    isContract: true,
    name: 'Dai',
    symbol: 'DAI',
    decimals: 18,
  })
})

describe('EntryChecksSection', () => {
  it('says the contract is there and answers as the entry claims', async () => {
    checks()
    expect(await screen.findByText('Found on Ethereum Mainnet')).toBeVisible()
    expect(
      screen.getByText(/Name, symbol and decimals match the contract/),
    ).toBeVisible()
    expect(readContractFacts).toHaveBeenCalledWith(1, ADDRESS)
  })

  it('quotes the contract where it says something else', async () => {
    vi.mocked(readContractFacts).mockResolvedValue({
      isContract: true,
      name: 'Dai',
      symbol: 'DAI',
      decimals: 6,
    })
    checks()
    const token = await row('Token')
    expect(token).toHaveTextContent('Name and symbol match the contract')
    expect(token).toHaveTextContent('The contract’s decimals are 6')
  })

  it('says when there is no contract, and compares no token then', async () => {
    vi.mocked(readContractFacts).mockResolvedValue({ isContract: false })
    checks()
    expect(
      await screen.findByText(
        'No contract at this address on Ethereum Mainnet',
      ),
    ).toBeVisible()
    expect(screen.queryByText('Token')).toBeNull()
  })

  it('never passes a read that failed: it says so and reads again', async () => {
    const user = userEvent.setup()
    vi.mocked(readContractFacts).mockRejectedValueOnce(new Error('down'))
    checks()
    const contract = await row('Contract')
    await waitFor(() =>
      expect(contract).toHaveTextContent('Ethereum Mainnet did not answer.'),
    )
    expect(contract).not.toHaveTextContent('Found')
    await user.click(
      within(contract).getByRole('button', { name: 'Try again' }),
    )
    await waitFor(() => expect(contract).toHaveTextContent('Found on Ethereum'))
  })

  it('names a network it does not read', async () => {
    checks({
      fields: [
        {
          label: 'Address',
          type: 'rich address',
          value:
            'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp:9FqpY62e1HqSqDvXXnx4DhTqErS27ngrvXsJVzhtpump',
        },
      ],
    })
    expect(await screen.findByText('Not checked on Solana')).toBeVisible()
    expect(readContractFacts).not.toHaveBeenCalled()
  })

  it('lists the other entries with the address, never the entry itself', async () => {
    const other = '0x66260c69d03837016d88c9877e61e08ef74c59f2'
    answers({
      related: [
        entry('0x01', LIST, 'This very entry'),
        // The same submission on another list has the same item ID.
        entry('0x01', other, 'On another list'),
        entry('0x02', LIST, 'A second one here'),
      ],
    })
    checks()
    const same = await row('Same address')
    await waitFor(() =>
      expect(within(same).getAllByRole('link')).toHaveLength(2),
    )
    expect(same).not.toHaveTextContent('This very entry')
    expect(
      within(same).getByRole('link', { name: /On another list/ }),
    ).toHaveAttribute('href', `/tcr/100/${other}/0x01`)
  })

  it('folds a long list of them behind a count', async () => {
    const user = userEvent.setup()
    answers({
      related: Array.from({ length: 7 }, (_, n) =>
        entry(`0x1${n}`, LIST, `Domain ${n}`),
      ),
    })
    checks()
    const same = await row('Same address')
    await user.click(
      await within(same).findByRole('button', { name: '3 more' }),
    )
    expect(within(same).getAllByRole('link')).toHaveLength(7)
  })

  it('gives the submitter’s record, leading to their profile', async () => {
    answers({
      requests: [{}, {}, {}],
      disputed: [{ resolved: true, disputeOutcome: 'Reject' }],
    })
    checks({ requesterName: 'requester' })
    const record = await screen.findByRole('link', {
      name: '3 requests · 1 challenged · 1 lost',
    })
    expect(record).toHaveAttribute('href', `/address/${PERSON}`)
    expect(screen.getByText('Requester')).toBeVisible()
  })

  it('is not there for an entry with nothing to check', () => {
    const { container } = checks({
      fields: [{ label: 'Name', type: 'text', value: 'Alice' }],
      requester: undefined,
    })
    expect(container.querySelector('section')).toBeNull()
  })
})

describe('recordLine', () => {
  const record = { requests: 0, capped: false, challenged: 0, lost: 0 }

  it.each([
    [{ ...record, requests: 1 }, '1 request · never challenged'],
    [
      { ...record, requests: 1000, capped: true, challenged: 26, lost: 7 },
      '1,000+ requests · 26 challenged · 7 lost',
    ],
    [
      { ...record, requests: 9, challenged: 2 },
      '9 requests · 2 challenged · none lost',
    ],
  ])('%j reads "%s"', (given, line) => expect(recordLine(given)).toBe(line))
})
