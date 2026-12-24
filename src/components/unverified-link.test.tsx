import React from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { clickOf } from 'utils/analytics-click'
import UnverifiedLink from './unverified-link'

vi.mock('./external-link-warning', () => ({
  default: ({
    visible,
    url,
    onConfirm,
  }: {
    visible: boolean
    url: string
    onConfirm: () => void
  }) =>
    visible ? (
      <div role="dialog">
        {url}
        <button type="button" onClick={onConfirm}>
          Confirm
        </button>
      </div>
    ) : null,
}))

const renderLink = (value?: unknown) =>
  render(<UnverifiedLink value={value}>Listing policy</UnverifiedLink>)

const attributesHolding = (container: HTMLElement, needle: string) =>
  [...container.querySelectorAll('*')].filter((element) =>
    [...element.attributes].some((attribute) =>
      attribute.value.includes(needle),
    ),
  )

const valueText = () =>
  screen.getByText(/Link could not be verified/).textContent ?? ''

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

  // Its words can be a file's name (file-display.tsx).
  it('is never counted by its words', () => {
    render(
      <UnverifiedLink value="https://other.example/a.pdf">
        Alice Smith passport
      </UnverifiedLink>,
    )
    expect(clickOf(screen.getByRole('button'))).toBeUndefined()
  })

  it.each(['javascript:alert(1)', '/ipfs/not-a-cid', 'http://other.example/x'])(
    'shows %s as plain text with no href',
    (value) => {
      const { container } = renderLink(value)
      expect(container.querySelector('a, [href]')).toBeNull()
      expect(
        screen.queryByRole('button', { name: 'Listing policy' }),
      ).toBeNull()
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

describe('UnverifiedLink with stored values of any type', () => {
  it.each([[1], [true], [{}], [[]], [null], [0], [Symbol.iterator]])(
    'renders nothing and does not throw for %s',
    (value) => {
      let container: HTMLElement | undefined
      expect(() => {
        container = renderLink(value).container
      }).not.toThrow()
      expect(container).toBeEmptyDOMElement()
    },
  )
})

describe('UnverifiedLink with a very long value', () => {
  const long = 'x'.repeat(1_000_000)
  const writeText = vi.fn().mockResolvedValue(undefined)

  beforeEach(() => {
    writeText.mockClear()
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    })
  })

  it('shows the first 120 characters and an ellipsis', () => {
    renderLink(long)
    expect(valueText()).toBe(
      `(Link could not be verified: ${'x'.repeat(120)}…)`,
    )
  })

  it('shows a short value whole, with no expand button', () => {
    renderLink('a'.repeat(120))
    expect(valueText()).toBe(`(Link could not be verified: ${'a'.repeat(120)})`)
    expect(screen.queryByRole('button', { name: 'Show full link' })).toBeNull()
  })

  it('expands in place up to 10,000 characters', () => {
    renderLink(long)
    fireEvent.click(screen.getByRole('button', { name: 'Show full link' }))
    expect(valueText()).toBe(
      `(Link could not be verified: ${'x'.repeat(10_000)}…)`,
    )
    expect(screen.queryByRole('button', { name: 'Show full link' })).toBeNull()
  })

  it('expands a value under 10,000 characters whole', () => {
    renderLink('y'.repeat(500))
    fireEvent.click(screen.getByRole('button', { name: 'Show full link' }))
    expect(valueText()).toBe(`(Link could not be verified: ${'y'.repeat(500)})`)
  })

  it('copies the exact full value, untrimmed', async () => {
    const padded = ` ${long} `
    renderLink(padded)
    fireEvent.click(screen.getByRole('button', { name: 'Copy link' }))
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1))
    expect(writeText.mock.calls[0][0]).toBe(padded)
  })

  it('keeps clicks on its buttons from reaching a clickable row', () => {
    const onRowClick = vi.fn()
    document.body.addEventListener('click', onRowClick)
    try {
      renderLink(long)
      fireEvent.click(screen.getByRole('button', { name: 'Show full link' }))
      fireEvent.click(screen.getByRole('button', { name: 'Copy link' }))
      expect(onRowClick).not.toHaveBeenCalled()
    } finally {
      document.body.removeEventListener('click', onRowClick)
    }
  })

  it('never puts the value in an attribute, collapsed or expanded', () => {
    const { container } = renderLink(long)
    expect(attributesHolding(container, 'xxxxxxxx')).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: 'Show full link' }))
    expect(attributesHolding(container, 'xxxxxxxx')).toEqual([])
  })

  it('never puts a short or whitespace-padded value in an attribute', () => {
    const { container } = renderLink('short-unverified-value')
    expect(attributesHolding(container, 'short-unverified-value')).toEqual([])
    const padded = renderLink(`  \n${'z'.repeat(500)}\t `)
    expect(attributesHolding(padded.container, 'zzzzzzzz')).toEqual([])
  })

  it('never puts an https value over the cap in an attribute', () => {
    const { container } = renderLink(
      `https://other.example/${'q'.repeat(5000)}`,
    )
    expect(attributesHolding(container, 'qqqqqqqq')).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: 'Show full link' }))
    expect(attributesHolding(container, 'qqqqqqqq')).toEqual([])
  })
})

describe('UnverifiedLink with an https value', () => {
  it('leaves no title on the button of an https link', () => {
    const { container } = renderLink(
      `https://other.example/${'a'.repeat(1000)}`,
    )
    expect(
      screen.getByRole('button', { name: 'Listing policy' }),
    ).toBeInTheDocument()
    expect(container.querySelector('[title]')).toBeNull()
  })

  it('opens a value of 2048 characters in a new tab after the confirm step', async () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null)
    const value = `https://other.example/${'a'.repeat(2048 - 'https://other.example/'.length)}`
    expect(value).toHaveLength(2048)
    const { container } = renderLink(value)
    expect(attributesHolding(container, 'aaaaaaaa')).toEqual([])
    await userEvent.click(
      screen.getByRole('button', { name: 'Listing policy' }),
    )
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }))
    expect(open).toHaveBeenCalledWith(value, '_blank', 'noopener,noreferrer')
    open.mockRestore()
  })

  it('keeps the confirm step when the value is padded with whitespace', async () => {
    renderLink('  https://other.example/policy.pdf \n')
    await userEvent.click(
      screen.getByRole('button', { name: 'Listing policy' }),
    )
    expect(await screen.findByRole('dialog')).toHaveTextContent(
      'https://other.example/policy.pdf',
    )
  })

  it('shows a value over 2048 characters as clipped text with the preview and copy controls', () => {
    const value = `https://other.example/${'a'.repeat(2100)}`
    renderLink(value)
    expect(screen.queryByRole('button', { name: 'Listing policy' })).toBeNull()
    expect(valueText()).toBe(
      `(Link could not be verified: ${value.slice(0, 120)}…)`,
    )
    expect(
      screen.getByRole('button', { name: 'Show full link' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Copy link' }),
    ).toBeInTheDocument()
  })

  it('applies the 2048 cap to the stored value, not to its trimmed form', () => {
    renderLink(`${' '.repeat(3000)}https://other.example/policy.pdf`)
    expect(screen.queryByRole('button', { name: 'Listing policy' })).toBeNull()
    expect(
      screen.getByRole('button', { name: 'Copy link' }),
    ).toBeInTheDocument()
  })
})

describe('UnverifiedLink state', () => {
  it('collapses again when the value changes after an expansion', () => {
    const first = 'x'.repeat(1000)
    const second = 'y'.repeat(1000)
    const { rerender } = renderLink(first)
    fireEvent.click(screen.getByRole('button', { name: 'Show full link' }))
    expect(valueText()).toBe(`(Link could not be verified: ${first})`)
    rerender(<UnverifiedLink value={second}>Listing policy</UnverifiedLink>)
    expect(valueText()).toBe(
      `(Link could not be verified: ${second.slice(0, 120)}…)`,
    )
  })
})

describe('UnverifiedLink with a URL that has credentials', () => {
  it.each([
    ['https://cdn.kleros.link@evil.example/ipfs/policy.pdf'],
    ['https://user:secret@other.example/policy.pdf'],
    ['https://:secret@other.example/policy.pdf'],
  ])('shows %s as text, with no button and no href', (value) => {
    const { container } = renderLink(value)
    expect(screen.queryByRole('button', { name: 'Listing policy' })).toBeNull()
    expect(container.querySelector('a, [href]')).toBeNull()
    expect(valueText()).toBe(`(Link could not be verified: ${value})`)
  })
})
