import React from 'react'
import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderWithProviders } from 'test/render'
import { DepositPanel } from './deposit-panel'

/* The money, before it is sent: every amount exact, and what it is for. */

const xdai = (value: bigint) => ({ value, decimals: 18, symbol: 'xDAI' })
const E18 = 10n ** 18n
const TOTAL = xdai((516n * E18) / 10n)

const panel = (
  overrides: Partial<React.ComponentProps<typeof DepositPanel>> = {},
) => {
  renderWithProviders(
    <DepositPanel
      headline={TOTAL}
      parts={[
        { key: 'base', label: 'Base deposit', amount: xdai(30n * E18) },
        {
          key: 'cost',
          label: 'Arbitration cost',
          amount: xdai((216n * E18) / 10n),
        },
      ]}
      period={{
        seconds: 302400,
        label: 'Challenge period',
        endLabel: 'Ends about',
        noneText: 'None: the request can be executed right away',
      }}
      outcomes={[]}
      action={null}
      {...overrides}
    />,
  )
  return within(screen.getByRole('group', { name: 'What happens next' }))
}

const row = (inside: ReturnType<typeof panel>, name: string) =>
  inside.getByText(name, { selector: 'dt' }).parentElement

describe('DepositPanel', () => {
  it('says the exact amount, what it is made of, and when the window ends', () => {
    const inside = panel()
    expect(inside.getByText('51.6')).toBeVisible()
    expect(row(inside, 'Base deposit')).toHaveTextContent('30 xDAI')
    expect(row(inside, 'Arbitration cost')).toHaveTextContent('21.6 xDAI')
    expect(row(inside, 'Challenge period')).toHaveTextContent('3d 12h')
    expect(row(inside, 'Ends about')).toHaveTextContent(/\d\d:\d\d UTC$/)
  })

  it('says what a list without a window means, with no end to name', () => {
    const inside = panel({
      period: {
        seconds: 0,
        label: 'Challenge period',
        endLabel: 'Ends about',
        noneText: 'None: the request can be executed right away',
      },
    })
    expect(row(inside, 'Challenge period')).toHaveTextContent(
      'None: the request can be executed right away',
    )
    expect(inside.queryByText('Ends about')).not.toBeInTheDocument()
  })

  it('does not add up two assets', () => {
    const inside = panel({
      headline: { value: 5n * E18, decimals: 18, symbol: 'sDAI' },
      extra: { label: 'arbitration deposit', amount: xdai(E18) },
      parts: [
        {
          key: 'stake',
          label: 'Stake, locked while listed',
          amount: { value: 5n * E18, decimals: 18, symbol: 'sDAI' },
        },
        { key: 'cost', label: 'Arbitration deposit', amount: xdai(E18) },
      ],
    })
    expect(inside.getByText(/arbitration deposit$/)).toHaveTextContent(
      '+ 1 xDAI arbitration deposit',
    )
    expect(
      inside.queryByText('Stake, locked while listed'),
    ).not.toBeInTheDocument()
  })
})
