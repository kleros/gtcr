import React from 'react'
import { render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { Avatar } from './avatar'

const loadCheckedImage = vi.hoisted(() =>
  vi.fn<(url: string | null) => Promise<string | null>>(),
)
vi.mock('utils/image-guard', async (importOriginal) => ({
  ...(await importOriginal<typeof import('utils/image-guard')>()),
  loadCheckedImage,
}))

const GATEWAY = 'https://cdn.kleros.link'
const ENTRY = 'QmT78zSuBmuS4z925WZfrqQ1qHaJ56DQaTfyMUF7F8ff5o'
const LIST = 'QmYwAPJzv5CZsnA625s3Xf2nemtYgPpHdWEz79ojWnPbdG'
const SEED = '0x0000000000000000000000000000000000000001'
const HINT = 'Image not previewed, open the item to view it'

describe('Avatar', () => {
  it('shows no <img> until the picture passes the check', async () => {
    let settle: (src: string | null) => void = () => {}
    loadCheckedImage.mockReturnValue(
      new Promise((resolve) => (settle = resolve)),
    )
    const { container } = render(
      <Avatar uri={`/ipfs/${ENTRY}/a.png`} seed={SEED} />,
    )
    await waitFor(() => expect(loadCheckedImage).toHaveBeenCalled())
    expect(container.querySelector('img')).toBeNull()

    settle(`${GATEWAY}/ipfs/${ENTRY}/a.png`)
    await waitFor(() =>
      expect(container.querySelector('img')).toHaveAttribute(
        'src',
        `${GATEWAY}/ipfs/${ENTRY}/a.png`,
      ),
    )
  })

  it('moves to the next source when the check refuses one', async () => {
    loadCheckedImage.mockImplementation(async (url) =>
      url?.includes(LIST) ? url : null,
    )
    const { container } = render(
      <Avatar uri={[`/ipfs/${ENTRY}/big.png`, `ipfs://${LIST}`]} seed={SEED} />,
    )
    await waitFor(() =>
      expect(container.querySelector('img')).toHaveAttribute(
        'src',
        `${GATEWAY}/ipfs/${LIST}`,
      ),
    )
    expect(loadCheckedImage).toHaveBeenCalledWith(
      `${GATEWAY}/ipfs/${ENTRY}/big.png`,
      expect.anything(),
    )
  })

  it('says the image is not previewed once every source is refused', async () => {
    loadCheckedImage.mockResolvedValue(null)
    const { container } = render(
      <Avatar uri={`/ipfs/${ENTRY}/big.png`} seed={SEED} size={34} />,
    )
    expect(await screen.findByRole('img', { name: HINT })).toBeInTheDocument()
    expect(container.querySelector('img, a, button')).toBeNull()
  })

  it('keeps the gem while the check runs', async () => {
    loadCheckedImage.mockReturnValue(new Promise(() => {}))
    const { container } = render(
      <Avatar uri={`/ipfs/${ENTRY}/a.png`} seed={SEED} />,
    )
    await waitFor(() => expect(loadCheckedImage).toHaveBeenCalled())
    expect(container.querySelector('[data-image-not-previewed]')).toBeNull()
    expect(container.querySelector('svg path')).not.toBeNull()
  })

  it('keeps the gem when no image is given', () => {
    const { container } = render(<Avatar uri={[null, '']} seed={SEED} />)
    expect(container.querySelector('[data-image-not-previewed]')).toBeNull()
  })

  it('never checks a source off the IPFS gateway, and says so', async () => {
    render(
      <Avatar uri="https://other.example/logo.png" seed={SEED} size={34} />,
    )
    expect(await screen.findByRole('img', { name: HINT })).toBeInTheDocument()
    expect(loadCheckedImage).not.toHaveBeenCalled()
  })
})
