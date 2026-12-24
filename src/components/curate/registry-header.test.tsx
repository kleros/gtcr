import React from 'react'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from 'test/render'
import { RegistryHeader } from './registry-header'

type Props = React.ComponentProps<typeof RegistryHeader>

const header = (props: Partial<Props>) =>
  renderWithProviders(
    <RegistryHeader
      title="Tokens"
      address="0x1111111111111111111111111111111111111111"
      chainId={100}
      kind="standard"
      itemName="token"
      primaryLabel="Submit token"
      facts={[]}
      parameters={[]}
      explainerId="how"
      explainerHeading="How it works"
      explainerSteps={[]}
      {...props}
    />,
  )

/*
 * The header's main action. A badges list takes no entries, and which kind
 * a Standard list is comes with its metadata: until then the button's place
 * is held, so a Submit button never shows and then goes.
 */
describe('RegistryHeader: the main action', () => {
  it('holds its place, with nothing to press, while the kind is read', () => {
    header({ primaryPending: true, onPrimary: vi.fn() })
    expect(screen.queryByRole('button', { name: /Submit token/ })).toBeNull()
    expect(screen.queryByText(/A deposit, not a fee/)).toBeNull()
  })

  it('offers the submit button, its amount and its note, on a list that takes entries', async () => {
    const onPrimary = vi.fn()
    header({ onPrimary, primaryAmount: '51.6 xDAI' })
    await userEvent.click(
      screen.getByRole('button', { name: 'Submit token · 51.6 xDAI' }),
    )
    expect(onPrimary).toHaveBeenCalledTimes(1)
    expect(screen.getByText(/A deposit, not a fee/)).toBeInTheDocument()
  })

  it('says why there is no button on a badges list', () => {
    header({ depositNote: 'Badges are retired.' })
    expect(screen.queryByRole('button', { name: /Submit token/ })).toBeNull()
    expect(screen.getByText('Badges are retired.')).toBeInTheDocument()
  })
})

describe('RegistryHeader: the way into reviewing', () => {
  it('opens the review page on this list, with how many wait there', () => {
    header({ review: { href: '/review?list=100:0x01', count: 1071 } })
    expect(
      screen.getByRole('link', { name: 'Review 1,071 open requests' }),
    ).toHaveAttribute('href', '/review?list=100:0x01')
  })

  it('counts one request as one, and offers nothing where none is open', () => {
    const { unmount } = header({ review: { href: '/review', count: 1 } })
    expect(
      screen.getByRole('link', { name: 'Review 1 open request' }),
    ).toBeInTheDocument()
    unmount()
    header({ review: { href: '/review', count: 0 } })
    expect(screen.queryByRole('link', { name: /Review/ })).toBeNull()
  })
})

describe('RegistryHeader: facts and parameters', () => {
  const facts = [
    { label: 'Challenge period', value: '3 days 12 hours' },
    {
      label: 'Challengers won',
      value: '185 of 258',
      title: 'Of the challenges the court has decided',
    },
  ]
  const parameters = [
    { label: 'Challenge period', value: '3 days 12 hours', hint: 'In all.' },
  ]

  it('opens and closes the parameters, and says which it is', async () => {
    header({ facts, parameters })
    const toggle = screen.getByRole('button', { name: 'Parameters' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(toggle).toHaveAttribute('aria-controls', 'registry-parameters')
  })

  // A phone's header leaves the facts out; the same facts are then among
  // the parameters, each of them once.
  it('has each fact among the parameters too, none of them twice', () => {
    const { container } = header({ facts, parameters })
    const list = container.querySelector<HTMLElement>(
      '#registry-parameters dl',
    )!
    expect(within(list).getAllByText('Challenge period')).toHaveLength(1)
    expect(within(list).getAllByText('Challengers won')).toHaveLength(1)
    expect(within(list).getByText('185 of 258')).toBeInTheDocument()
  })
})
