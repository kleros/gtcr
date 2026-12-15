import React from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import {
  ImageNotPreviewedCard,
  ImageNotPreviewedLabel,
} from './image-not-previewed'

vi.mock('./external-link-warning', () => ({
  default: ({ visible, url }: { visible: boolean; url: string }) =>
    visible ? <div role="dialog">{url}</div> : null,
}))

const CID = 'QmT78zSuBmuS4z925WZfrqQ1qHaJ56DQaTfyMUF7F8ff5o'
const HINT = 'Image not previewed, open the item to view it'

describe('ImageNotPreviewedCard', () => {
  it('links a gateway image straight to a new tab', () => {
    render(<ImageNotPreviewedCard value={`/ipfs/${CID}/logo.svg`} />)
    expect(screen.getByText('Image not previewed here')).toBeInTheDocument()
    const link = screen.getByRole('link', { name: 'Open in a new tab' })
    expect(link).toHaveAttribute(
      'href',
      `https://cdn.kleros.link/ipfs/${CID}/logo.svg`,
    )
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  })

  it('opens an image on another https host only through the warning', async () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null)
    const { container } = render(
      <ImageNotPreviewedCard value="https://other.example/logo.png" />,
    )
    expect(container.querySelector('a, [href]')).toBeNull()

    await userEvent.click(
      screen.getByRole('button', { name: 'Open in a new tab' }),
    )
    expect(await screen.findByRole('dialog')).toHaveTextContent(
      'https://other.example/logo.png',
    )
    expect(open).not.toHaveBeenCalled()
  })

  it.each(['http://other.example/logo.png', 'javascript:alert(1)', 'logo.png'])(
    'shows %s through the unverified link text, never as a link',
    (value) => {
      const { container } = render(<ImageNotPreviewedCard value={value} />)
      expect(container.querySelector('a, [href]')).toBeNull()
      expect(
        screen.queryByRole('button', { name: 'Open in a new tab' }),
      ).toBeNull()
      expect(
        screen.getByText(`(Link could not be verified: ${value})`),
      ).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Copy link' })).toBeVisible()
    },
  )

  it.each([[1], [true], [{}], [[]]])(
    'renders a non-string value %j as empty, without throwing',
    (value) => {
      expect(() =>
        render(<ImageNotPreviewedCard value={value} />),
      ).not.toThrow()
      expect(screen.getByText('Image not previewed here')).toBeInTheDocument()
      expect(screen.queryByRole('link')).toBeNull()
      expect(screen.queryByRole('button')).toBeNull()
    },
  )
})

describe('ImageNotPreviewedCard with a long value', () => {
  it('shows only the first 120 characters of a 1 MB value, in no attribute', () => {
    const value = `data:image/svg+xml;base64,${'A'.repeat(1_000_000)}`
    const { container } = render(<ImageNotPreviewedCard value={value} />)
    expect(
      screen.getByText(`(Link could not be verified: ${value.slice(0, 120)}…)`),
    ).toBeInTheDocument()
    expect(container.innerHTML.length).toBeLessThan(2000)
    expect(container.querySelector('a, [href]')).toBeNull()
    expect(
      screen.getByRole('button', { name: 'Show full link' }),
    ).toBeInTheDocument()
  })
})

describe('ImageNotPreviewedLabel', () => {
  it('says "Image not previewed" in a large slot, with no link', () => {
    const { container } = render(<ImageNotPreviewedLabel side={156} />)
    expect(container).toHaveTextContent('Image not previewed')
    expect(container.querySelector('a, button')).toBeNull()
  })

  it('is an image-off icon carrying the words in a small slot', () => {
    const { container } = render(<ImageNotPreviewedLabel side={32} />)
    const icon = screen.getByRole('img', { name: HINT })
    expect(icon).toHaveAttribute('title', HINT)
    expect(container.querySelector('a, button')).toBeNull()
  })
})
