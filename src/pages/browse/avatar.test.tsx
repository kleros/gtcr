import React from 'react'
import { render, waitFor } from '@testing-library/react'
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

  it('keeps the gem when every source is refused', async () => {
    loadCheckedImage.mockResolvedValue(null)
    const { container } = render(
      <Avatar uri={`/ipfs/${ENTRY}/big.png`} seed={SEED} />,
    )
    await waitFor(() => expect(loadCheckedImage).toHaveBeenCalled())
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(container.querySelector('img')).toBeNull()
    expect(container.querySelector('svg')).not.toBeNull()
  })

  it('never checks a source off the IPFS gateway', async () => {
    render(<Avatar uri="https://other.example/logo.png" seed={SEED} />)
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(loadCheckedImage).not.toHaveBeenCalled()
  })
})
