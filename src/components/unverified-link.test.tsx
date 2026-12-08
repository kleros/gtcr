import React from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import UnverifiedLink from './unverified-link'

vi.mock('./external-link-warning', () => ({
  default: ({ visible, url }: { visible: boolean; url: string }) =>
    visible ? <div role="dialog">{url}</div> : null,
}))

const renderLink = (value?: string) =>
  render(<UnverifiedLink value={value}>Listing policy</UnverifiedLink>)

describe('UnverifiedLink', () => {
  it('opens an https link through the external-link warning, not by navigation', async () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null)
    const { container } = renderLink('https://other.example/policy.pdf')
    expect(container.querySelector('a, [href]')).toBeNull()

    await userEvent.click(
      screen.getByRole('button', { name: 'Listing policy' }),
    )
    expect(await screen.findByRole('dialog')).toHaveTextContent(
      'https://other.example/policy.pdf',
    )
    expect(open).not.toHaveBeenCalled()
  })

  it.each(['javascript:alert(1)', '/ipfs/not-a-cid', 'http://other.example/x'])(
    'shows %s as plain text with no href',
    (value) => {
      const { container } = renderLink(value)
      expect(container.querySelector('a, [href], button')).toBeNull()
      expect(container).toHaveTextContent('Listing policy')
      expect(
        screen.getByText(`(Link could not be verified: ${value})`),
      ).toBeInTheDocument()
    },
  )

  it('cuts a long value to 120 characters', () => {
    const value = `/ipfs/${'x'.repeat(5000)}`
    renderLink(value)
    expect(
      screen.getByText(`(Link could not be verified: ${value.slice(0, 120)}…)`),
    ).toBeInTheDocument()
  })

  it.each([undefined, '', '   '])('renders nothing for %j', (value) => {
    const { container } = renderLink(value)
    expect(container).toBeEmptyDOMElement()
  })
})
