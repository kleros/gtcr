import React from 'react'
import { waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from 'test/render'
import { ColumnField } from './fields'

// jsdom's Blob has no arrayBuffer(), which browsers have and the preview check reads picked images with.
if (!('arrayBuffer' in Blob.prototype))
  Object.defineProperty(Blob.prototype, 'arrayBuffer', {
    value(this: Blob) {
      return new Promise<ArrayBuffer>((resolve, reject) => {
        const reader = new FileReader()
        reader.addEventListener('load', () =>
          resolve(reader.result as ArrayBuffer),
        )
        reader.addEventListener('error', () => reject(reader.error))
        reader.readAsArrayBuffer(this)
      })
    },
  })

const toPng = vi.hoisted(() => vi.fn<(file: File) => Promise<File>>())
vi.mock('utils/image-to-png', () => ({ toPng }))
vi.mock('@kleros/kleros-app', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kleros/kleros-app')>()),
  useAtlasProvider: () => ({ roleRestrictions: undefined }),
}))

const COLUMN = { label: 'Logo', type: 'image' } as Column

// The first bytes of a PNG, JPEG and WebP of the given size, enough for the preview check.
const pngBytes = (w: number, h: number) => {
  const b = new Uint8Array(45)
  const view = new DataView(b.buffer)
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  view.setUint32(8, 13)
  b.set([0x49, 0x48, 0x44, 0x52], 12)
  view.setUint32(16, w)
  view.setUint32(20, h)
  b.set([8, 2, 0, 0, 0], 24)
  b.set([0x49, 0x44, 0x41, 0x54], 37)
  return b
}
const jpegBytes = (w: number, h: number) =>
  Uint8Array.from([
    ...[0xff, 0xd8, 0xff, 0xc0, 0, 11, 8, h >> 8, h & 255, w >> 8, w & 255],
    ...[1, 1, 0x11, 0, 0xff, 0xda, 0, 8, 1, 1, 0, 0, 63, 0, 0xff, 0xd9],
  ])
const webpBytes = (w: number, h: number) => {
  const b = new Uint8Array(30)
  const view = new DataView(b.buffer)
  b.set([0x52, 0x49, 0x46, 0x46], 0)
  view.setUint32(4, 22, true)
  b.set([0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x4c], 8)
  view.setUint32(16, 5, true)
  b[20] = 0x2f
  const bits = (w - 1) | ((h - 1) << 14)
  view.setUint32(21, bits, true)
  return b
}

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
    const png = new File([pngBytes(64, 64)], 'mark.png', { type: 'image/png' })
    toPng.mockResolvedValue(png)

    const onCommit = await pickImage(svg)

    await waitFor(() => expect(onCommit).toHaveBeenCalledWith(png))
    expect(toPng).toHaveBeenCalledWith(svg)
  })

  it.each([
    ['photo.png', 'image/png', pngBytes(640, 480)],
    ['photo.jpg', 'image/jpeg', jpegBytes(640, 480)],
    ['photo.webp', 'image/webp', webpBytes(640, 480)],
  ])('keeps %s as picked', async (name, type, bytes) => {
    const file = new File([bytes], name, { type })

    const onCommit = await pickImage(file)

    await waitFor(() => expect(onCommit).toHaveBeenCalledWith(file))
    expect(toPng).not.toHaveBeenCalled()
  })

  it.each([
    ['a banner wider than 8192 px', 'image/png', pngBytes(9000, 1000)],
    ['a PNG over 50 megapixels', 'image/png', pngBytes(8000, 8000)],
    [
      'a file that is not the image it claims',
      'image/jpeg',
      new Uint8Array([1, 2, 3]),
    ],
  ])('refuses %s before upload, naming the limits', async (_, type, bytes) => {
    const onCommit = await pickImage(new File([bytes], 'big.png', { type }))

    expect(
      await waitFor(() =>
        document.querySelector('[role=alert]')?.textContent?.trim(),
      ),
    ).toBe(
      'Curate would not preview this image. Use one of at most 8,192 px per side and 50 megapixels, all frames counted.',
    )
    expect(onCommit).not.toHaveBeenCalled()
  })

  it('says so when a picked image cannot be read', async () => {
    const file = new File([pngBytes(64, 64)], 'photo.png', {
      type: 'image/png',
    })
    vi.spyOn(file, 'arrayBuffer').mockRejectedValue(
      new Error('changed on disk'),
    )

    const onCommit = await pickImage(file)

    expect(
      await waitFor(() =>
        document.querySelector('[role=alert]')?.textContent?.trim(),
      ),
    ).toBe('This image could not be read.')
    expect(onCommit).not.toHaveBeenCalled()
  })

  it('checks an SVG after it is converted', async () => {
    const svg = new File(['<svg/>'], 'huge.svg', { type: 'image/svg+xml' })
    toPng.mockResolvedValue(
      new File([pngBytes(20000, 20000)], 'huge.png', { type: 'image/png' }),
    )

    const onCommit = await pickImage(svg)

    expect(
      await waitFor(() =>
        document.querySelector('[role=alert]')?.textContent?.trim(),
      ),
    ).toMatch(/^Curate would not preview this image/)
    expect(onCommit).not.toHaveBeenCalled()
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
