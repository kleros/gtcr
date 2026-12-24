import React from 'react'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from 'test/render'

const FILE = `https://cdn.kleros.link/ipfs/QmPaZoueeSTmPKBnQr53W6RgvwsSX6sHxzK8eK9VnYF6zF/policy.pdf`
const OLD = `https://cdn.kleros.link/ipfs/QmT78zSuBmuS4z925WZfrqQ1qHaJ56DQaTfyMUF7F8ff5o/policy.pdf`
const LIST = `0x${'a'.repeat(40)}`
const ITEM = `0x${'1'.repeat(64)}`

vi.mock('@kleros/ui-components-library', () => ({
  FileViewer: ({ url }: { url: string }) => (
    <div>
      <p>{url}</p>
      <button type="button" id="pdf-zoom-in" />
    </div>
  ),
}))
vi.mock('hooks/use-policy-history', () => ({
  usePolicyHistory: () => ({
    data: [
      {
        txHash: '0xold',
        policyURI:
          '/ipfs/QmT78zSuBmuS4z925WZfrqQ1qHaJ56DQaTfyMUF7F8ff5o/policy.pdf',
        startDate: '2024-03-01T00:00:00Z',
        endDate: '2025-06-05T00:00:00Z',
      },
      {
        txHash: '0xnew',
        policyURI:
          '/ipfs/QmPaZoueeSTmPKBnQr53W6RgvwsSX6sHxzK8eK9VnYF6zF/policy.pdf',
        startDate: '2025-06-05T00:00:00Z',
        endDate: null,
      },
    ],
    isLoading: false,
    isError: false,
  }),
}))

import AttachmentDisplay from '.'

const Where = () => {
  const { pathname, search } = useLocation()
  return (
    <output data-testid="where">{decodeURIComponent(pathname + search)}</output>
  )
}
const where = () => screen.getByTestId('where').textContent
const open = (path: string, params: Record<string, string>) =>
  renderWithProviders(
    <>
      <Routes>
        <Route
          path="/tcr/:chainId/:tcrAddress"
          element={<AttachmentDisplay policyKind="standard" />}
        />
        <Route
          path="/tcr/:chainId/:tcrAddress/:itemID"
          element={<AttachmentDisplay />}
        />
      </Routes>
      <Where />
    </>,
    { route: `${path}?${new URLSearchParams(params).toString()}` },
  )

describe('the file viewer', () => {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1232)
  })

  it('names a policy as one, and its toolbar for a screen reader', async () => {
    open(`/tcr/100/${LIST}`, { attachment: FILE, isPolicy: 'true' })
    expect(
      screen.getByRole('heading', { level: 1, name: 'Listing policy' }),
    ).toBeInTheDocument()
    expect(await screen.findByText(FILE)).toBeInTheDocument()
    expect(
      await screen.findByRole('button', { name: 'Zoom in' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open the file' })).toHaveAttribute(
      'href',
      FILE,
    )
  })

  it('says where it leads when there is nothing to go back to', async () => {
    const user = userEvent.setup()
    open(`/tcr/100/${LIST}`, { attachment: FILE, isPolicy: 'true', page: '2' })
    await user.click(screen.getByRole('button', { name: 'Go to the list' }))
    expect(where()).toBe(`/tcr/100/${LIST}?page=2`)
  })

  it('names the entry on an entry’s page, and calls a file a file', () => {
    open(`/tcr/100/${LIST}/${ITEM}`, { attachment: FILE })
    expect(
      screen.getByRole('heading', { level: 1, name: 'Attached file' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Go to the entry' }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Past versions' }),
    ).not.toBeInTheDocument()
  })

  it('opens a past version, dates it and leads to the current one', async () => {
    const user = userEvent.setup()
    open(`/tcr/100/${LIST}`, { attachment: FILE, isPolicy: 'true' })
    await user.click(screen.getByRole('button', { name: 'Past versions' }))
    const dialog = await screen.findByRole('dialog')
    const [current, past] = within(dialog).getAllByRole('listitem')
    expect(current).toHaveTextContent('Since 5 Jun 2025CurrentOn screen')
    expect(past).toHaveTextContent('1 Mar 2024 to 5 Jun 2025')
    await user.click(within(past).getByRole('button', { name: 'Read it' }))
    expect(await screen.findByText(OLD)).toBeInTheDocument()
    expect(screen.getByRole('note')).toHaveTextContent(
      'A past version, in force from 1 Mar 2024 to 5 Jun 2025.',
    )
    await user.click(
      screen.getByRole('button', { name: 'Read the current one' }),
    )
    await waitFor(() => expect(screen.queryByRole('note')).toBeNull())
    expect(where()).toContain(FILE)
  })

  it('offers the way back from an address it will not open', () => {
    open(`/tcr/100/${LIST}`, { attachment: 'https://example.com/a.pdf' })
    expect(
      screen.getByText('This file cannot be shown here.'),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Go to the list' }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: 'Open the file' }),
    ).not.toBeInTheDocument()
  })
})
