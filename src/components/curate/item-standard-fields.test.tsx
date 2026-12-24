import React from 'react'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderWithProviders } from 'test/render'
import { EntryFields, siteOf, type EntryField } from './item-standard-fields'

const field = (
  label: string,
  value: unknown,
  type = 'text',
  changes: Partial<EntryField> = {},
) => ({ label, value, type, isIdentifier: true, ...changes }) as EntryField

describe('siteOf', () => {
  it('reads the site a text column holds, when its name asks for one', () => {
    expect(siteOf(field('Domain name', 'app.uniswap.org'))).toBe(
      'https://app.uniswap.org',
    )
    expect(siteOf(field('Website', ' https://kleros.io/curate '))).toBe(
      'https://kleros.io/curate',
    )
    expect(siteOf(field('Project URL', 'xn--bcher-kva.example/a?b=c'))).toBe(
      'https://xn--bcher-kva.example/a?b=c',
    )
  })

  it('leaves alone what only looks like one', () => {
    // Its column does not say it is a site: a token can be called this.
    expect(siteOf(field('Name', 'yearn.finance'))).toBeUndefined()
    // Not a site, or a site and something else.
    for (const value of [
      '',
      'none',
      'see kleros.io',
      'kleros.io and court.kleros.io',
      'https://kleros.io@evil.example',
      'javascript:alert(1)',
      'ftp://kleros.io',
      '10.0.0.1',
      42,
      null,
      { a: 1 },
    ])
      expect(siteOf(field('Domain', value)), String(value)).toBeUndefined()
    // A link column has its own warning already.
    expect(siteOf(field('Website', 'kleros.io', 'link'))).toBeUndefined()
  })
})

describe('EntryFields', () => {
  it('opens a domain behind the external link warning', async () => {
    const user = userEvent.setup()
    renderWithProviders(
      <EntryFields fields={[field('Domain name', 'app.uniswap.org')]} />,
      { route: '/tcr/100/0x1/0x2' },
    )
    const link = screen.getByRole('link', { name: 'app.uniswap.org' })
    expect(link).toHaveAttribute('href', 'https://app.uniswap.org')
    expect(link.getAttribute('rel')).toContain('ugc')
    await user.click(link)
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent('app.uniswap.org')
  })

  it('says which network a chain id stands for, when it is one it knows', () => {
    renderWithProviders(
      <EntryFields
        fields={[
          field('EVM Chain ID', '43114', 'number'),
          field('Chain ID', '999999999', 'number'),
          field('Decimals', '18', 'number'),
        ]}
      />,
    )
    const values = screen
      .getAllByRole('definition')
      .map(({ textContent }) => textContent)
    expect(values).toEqual(['43114 Avalanche', '999999999', '18'])
  })
})
