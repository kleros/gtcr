import React from 'react'
import { waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from 'test/render'
import { ColumnField } from './fields'

const toPng = vi.hoisted(() => vi.fn<(file: File) => Promise<File>>())
vi.mock('utils/image-to-png', () => ({ toPng }))
vi.mock('@kleros/kleros-app', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kleros/kleros-app')>()),
  useAtlasProvider: () => ({ roleRestrictions: undefined }),
}))

const COLUMN = { label: 'Logo', type: 'image' } as Column

const pickImage = async (file: File) => {
  const onCommit = vi.fn()
  const { container } = renderWithProviders(
    <ColumnField
      column={COLUMN}
      value=""
      showError={false}
      onChange={() => {}}
      onBlur={() => {}}
      onCommit={onCommit}
    />,
  )
  const input = container.querySelector<HTMLInputElement>('input[type=file]')
  if (!input) throw new Error('no file input')
  await userEvent.upload(input, file)
  return onCommit
}

describe('ColumnField image upload', () => {
  it('converts an SVG item image to PNG before it is stashed for upload', async () => {
    const svg = new File(['<svg/>'], 'mark.svg', { type: 'image/svg+xml' })
    const png = new File(['png'], 'mark.png', { type: 'image/png' })
    toPng.mockResolvedValue(png)

    const onCommit = await pickImage(svg)

    await waitFor(() => expect(onCommit).toHaveBeenCalledWith(png))
    expect(toPng).toHaveBeenCalledWith(svg)
  })

  it.each([
    ['photo.png', 'image/png'],
    ['photo.jpg', 'image/jpeg'],
    ['photo.webp', 'image/webp'],
  ])('keeps %s as picked', async (name, type) => {
    const file = new File(['x'], name, { type })

    const onCommit = await pickImage(file)

    await waitFor(() => expect(onCommit).toHaveBeenCalledWith(file))
    expect(toPng).not.toHaveBeenCalled()
  })

  it('refuses an SVG that cannot be converted', async () => {
    const svg = new File(['<svg'], 'bad.svg', { type: 'image/svg+xml' })
    toPng.mockRejectedValue(new Error('This image could not be read.'))

    const onCommit = await pickImage(svg)

    expect(
      await waitFor(() =>
        document.querySelector('[role=alert]')?.textContent?.trim(),
      ),
    ).toBe('This image could not be read.')
    expect(onCommit).not.toHaveBeenCalled()
  })
})
