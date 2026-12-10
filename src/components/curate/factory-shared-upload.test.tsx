import React from 'react'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Roles } from '@kleros/kleros-app'
import { renderWithProviders } from 'test/render'
import { NOT_PREVIEWED_PICK } from 'utils/picked-image'
import { UploadField } from './factory-shared-fields'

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

const uploadFile = vi.hoisted(() =>
  vi.fn<(file: File, role: unknown) => Promise<string>>(),
)
vi.mock('config/wagmi', () => ({ appKitModal: null }))
vi.mock('hooks/use-url-chain-id', () => ({ default: () => undefined }))
vi.mock('wagmi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('wagmi')>()),
  useAccount: () => ({ isConnected: true, chainId: 100 }),
  useSwitchChain: () => ({ switchChain: () => {}, isPending: false }),
}))
vi.mock('@kleros/kleros-app', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kleros/kleros-app')>()),
  useAtlasProvider: () => ({
    isVerified: true,
    isSigningIn: false,
    authoriseUser: () => {},
    uploadFile,
    roleRestrictions: undefined,
  }),
}))

// The first bytes of a PNG of the given size, enough for the preview check.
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

const pickLogo = async (bytes: Uint8Array<ArrayBuffer>) => {
  const onChange = vi.fn()
  const { container } = renderWithProviders(
    <UploadField
      id="logo"
      label="Logo"
      kind="image"
      role={Roles.Logo}
      value=""
      what="the logo"
      onChange={onChange}
    />,
  )
  const input = container.querySelector<HTMLInputElement>('input[type=file]')
  if (!input) throw new Error('no file input')
  await userEvent.upload(
    input,
    new File([bytes], 'logo.png', { type: 'image/png' }),
  )
  return onChange
}

describe('UploadField logo', () => {
  it('refuses a PNG logo the viewers would not preview, before uploading it', async () => {
    uploadFile.mockResolvedValue(
      '/ipfs/QmT78zSuBmuS4z925WZfrqQ1qHaJ56DQaTfyMUF7F8ff5o/logo.png',
    )
    const onChange = await pickLogo(pngBytes(9000, 900))
    expect(
      await waitFor(() => {
        const text = screen.queryByText(NOT_PREVIEWED_PICK)
        if (!text) throw new Error('no message yet')
        return text
      }),
    ).toBeInTheDocument()
    expect(uploadFile).not.toHaveBeenCalled()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('uploads a PNG logo within the limits', async () => {
    uploadFile.mockResolvedValue(
      '/ipfs/QmT78zSuBmuS4z925WZfrqQ1qHaJ56DQaTfyMUF7F8ff5o/logo.png',
    )
    const onChange = await pickLogo(pngBytes(512, 512))
    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith(
        '/ipfs/QmT78zSuBmuS4z925WZfrqQ1qHaJ56DQaTfyMUF7F8ff5o/logo.png',
      ),
    )
    expect(screen.queryByText(NOT_PREVIEWED_PICK)).toBeNull()
  })
})
