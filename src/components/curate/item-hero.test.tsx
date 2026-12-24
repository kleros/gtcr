import React from 'react'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from 'test/render'
import { EntryStatus } from './entry-status'
import { EntryCrumbs } from './item-hero'
import { CopyId, HeroFacts } from './item-hero-facts'
import { FieldValue } from './item-standard-fields'

// A plain address asks for the wallet's chain when the URL names none.
vi.mock('hooks/use-web3-context', () => ({ useWeb3Context: () => ({}) }))

const NOW = Date.UTC(2026, 11, 24, 13) / 1000
const HOUR = 3600
const PERSON = '0x03f28fd8e91e5c821cc7aa4da3fed7c4de0102aa'
const CONTRACT = '0x66260C69d03837016d88c9877e61e08Ef74C59F2'

/* The entry page's first lines: where it sits, its status, and the facts. */
describe('the entry hero', () => {
  it('leads back to the list, and says which chain the list is on', () => {
    renderWithProviders(
      <EntryCrumbs
        listHref="/tcr/100/0x1"
        listTitle="Kleros Tokens"
        chainId={100}
        entryName="Token"
      />,
    )
    expect(
      screen.getByRole('link', { name: 'Kleros Tokens on Gnosis' }),
    ).toHaveAttribute('href', '/tcr/100/0x1')
    expect(screen.getByText('Token')).toHaveAttribute('aria-current', 'page')
  })

  it('reads as one sentence: the status, then when and by whom', () => {
    renderWithProviders(
      <HeroFacts
        when={{ label: 'Submitted', at: NOW - 3 * HOUR }}
        status="Registered"
        by={PERSON}
        challengedBy={CONTRACT}
        bounty={{ figure: '30', symbol: 'xDAI' }}
        now={NOW}
      />,
    )
    expect(screen.getByText(/^Submitted.*by/)).toBeVisible()
    expect(screen.getByRole('link', { name: '0x03f2…02aa' })).toHaveAttribute(
      'href',
      `/address/${PERSON}`,
    )
    expect(screen.getByText(/^Challenged by/)).toBeVisible()
    expect(screen.getByText('30 xDAI')).toBeVisible()
  })

  it('does not say "Submitted" twice beside a status that says it', () => {
    renderWithProviders(
      <>
        <EntryStatus
          status={{
            tone: 'window',
            label: 'Submitted',
            deadline: NOW + 80 * HOUR,
            deadlineVerb: 'to challenge',
          }}
          now={NOW}
          clock={false}
        />
        <HeroFacts
          when={{ label: 'Submitted', at: NOW - 3 * HOUR }}
          status="Submitted"
          by={PERSON}
          now={NOW}
        />
      </>,
    )
    const [status, hidden] = screen.getAllByText('Submitted')
    // The second is for a screen reader alone.
    expect(status).not.toHaveStyle({ position: 'absolute' })
    expect(hidden).toHaveStyle({ position: 'absolute' })
    // Nor the time left, which the page's clock gives.
    expect(screen.queryByText(/to challenge/)).toBeNull()
  })

  it('keeps a status detail that is no countdown', () => {
    renderWithProviders(
      <EntryStatus
        status={{
          tone: 'contested',
          label: 'Challenged',
          detail: 'jurors deciding',
        }}
        now={NOW}
        clock={false}
      />,
    )
    expect(screen.getByText('· jurors deciding')).toBeVisible()
  })
})

describe('an address on the entry’s own page', () => {
  const rich = {
    label: 'Address',
    type: 'rich address',
    value: `eip155:8453:${CONTRACT}`,
  }

  it.each([
    ['a rich address', rich],
    ['a plain address', { ...rich, type: 'address', value: CONTRACT }],
  ])('shows every character of %s', (_, field) => {
    renderWithProviders(<FieldValue field={field} detailed />, {
      route: '/tcr/100/0x1/0x2',
    })
    expect(screen.getByText(CONTRACT)).toBeVisible()
  })

  it('names its network under it', () => {
    renderWithProviders(<FieldValue field={rich} detailed />)
    expect(screen.getByText('Base Mainnet')).toBeVisible()
  })

  it('is shortened anywhere else', () => {
    renderWithProviders(<FieldValue field={rich} />)
    expect(screen.queryByText(CONTRACT)).toBeNull()
    expect(screen.getByText('0x6626…59F2')).toBeVisible()
  })
})

describe('CopyId', () => {
  it('copies the whole ID and says so', async () => {
    const user = userEvent.setup()
    const id = `0x${'ab'.repeat(32)}`
    const writeText = vi
      .spyOn(navigator.clipboard, 'writeText')
      .mockResolvedValue()
    renderWithProviders(<CopyId id={id} />)
    await user.click(screen.getByRole('button', { name: /copy item ID/ }))
    expect(writeText).toHaveBeenCalledWith(id)
    expect(screen.getByRole('status')).toHaveTextContent('Item ID copied')
  })
})
