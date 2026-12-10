import React from 'react'
import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderWithProviders } from 'test/render'
import FileDisplay from './file-display'

const CID = 'QmT78zSuBmuS4z925WZfrqQ1qHaJ56DQaTfyMUF7F8ff5o'

describe('FileDisplay', () => {
  it('opens a valid IPFS file in the viewer', () => {
    renderWithProviders(<FileDisplay value={`/ipfs/${CID}/terms.pdf`} />)
    expect(
      screen.getByRole('button', { name: 'View file terms.pdf' }),
    ).toBeInTheDocument()
  })

  it('opens an https file on another site only through the warning', () => {
    const { container } = renderWithProviders(
      <FileDisplay value="https://other.example/terms.pdf" />,
    )
    expect(container.querySelector('a, [href]')).toBeNull()
    expect(
      screen.getByRole('button', { name: 'terms.pdf' }),
    ).not.toHaveAttribute('title')
  })

  it('shows any other value as text with the file name', () => {
    const { container } = renderWithProviders(
      <FileDisplay value="/ipfs/not-a-cid/terms.pdf" />,
    )
    expect(container.querySelector('a, [href]')).toBeNull()
    expect(screen.queryByRole('button', { name: 'terms.pdf' })).toBeNull()
    expect(container).toHaveTextContent(
      'terms.pdf(Link could not be verified: /ipfs/not-a-cid/terms.pdf)',
    )
  })

  it('labels a refused value with a file name over 120 characters as File', () => {
    const value = `/ipfs/not-a-cid/${'x'.repeat(1_000_000)}.pdf`
    const { container } = renderWithProviders(<FileDisplay value={value} />)
    expect(container).toHaveTextContent(/^File\(Link could not be verified:/)
    expect(container.innerHTML.length).toBeLessThan(2000)
  })
})
