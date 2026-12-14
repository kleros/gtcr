import React from 'react'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { Avatar } from './board-rows'

const loadCheckedImage = vi.hoisted(() =>
  vi.fn<(url: string | null) => Promise<string | null>>(),
)
vi.mock('utils/image-guard', async (importOriginal) => ({
  ...(await importOriginal<typeof import('utils/image-guard')>()),
  loadCheckedImage,
}))

const LOGO = '/ipfs/QmT78zSuBmuS4z925WZfrqQ1qHaJ56DQaTfyMUF7F8ff5o/logo.svg'
const SEED = '0x0000000000000000000000000000000000000001'

describe('dashboard Avatar', () => {
  it('lets screen readers hear that a refused logo is not previewed', async () => {
    loadCheckedImage.mockResolvedValue(null)
    render(<Avatar logo={LOGO} seed={SEED} />)
    expect(
      await screen.findByRole('img', {
        name: 'Image not previewed, open the item to view it',
      }),
    ).toBeInTheDocument()
  })

  it('keeps the decorative gem hidden when there is no logo', () => {
    const { container } = render(<Avatar seed={SEED} />)
    expect(screen.queryByRole('img')).toBeNull()
    expect(container.querySelector('[aria-hidden]')).not.toBeNull()
  })
})
