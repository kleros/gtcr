import React from 'react'
import { screen } from '@testing-library/react'
import { ItemTypes } from '@kleros/gtcr-encoder'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from 'test/render'
import DisplaySelector from './display-selector'

const loadCheckedImage = vi.hoisted(() =>
  vi.fn<(url: string | null) => Promise<string | null>>(),
)
vi.mock('utils/image-guard', async (importOriginal) => ({
  ...(await importOriginal<typeof import('utils/image-guard')>()),
  loadCheckedImage,
}))

const CID = 'QmT78zSuBmuS4z925WZfrqQ1qHaJ56DQaTfyMUF7F8ff5o'
const VALUE = `/ipfs/${CID}/photo.svg`

describe('DisplaySelector image the check refuses', () => {
  it('shows the card with a link to the gateway on the item page', async () => {
    loadCheckedImage.mockResolvedValue(null)
    renderWithProviders(
      <DisplaySelector type={ItemTypes.IMAGE} value={VALUE} linkImage />,
    )
    expect(
      await screen.findByRole('link', { name: 'Open in a new tab' }),
    ).toHaveAttribute('href', `https://cdn.kleros.link${VALUE}`)
  })

  it('shows a label with no link in a list row', async () => {
    loadCheckedImage.mockResolvedValue(null)
    const { container } = renderWithProviders(
      <DisplaySelector
        type={ItemTypes.IMAGE}
        value={VALUE}
        linkImage
        truncateLinks
      />,
    )
    expect(await screen.findByText('Image not previewed')).toBeInTheDocument()
    expect(container.querySelector('a')).toBeNull()
  })
})
