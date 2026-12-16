import React from 'react'
import { fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from 'test/render'
import { SiteSearchButton, useSiteSearch } from './site-search'

// The dialog itself is tested in site-search-dialog.test.tsx.
vi.mock('./site-search-dialog', () => ({
  default: ({ open, onClose }: { open: boolean; onClose: () => void }) =>
    open ? (
      <div role="dialog" aria-label="Find">
        <button type="button" onClick={onClose}>
          Close
        </button>
      </div>
    ) : null,
}))

/*
 * The app bar's two magnifiers, the pill's and the phones' (Fortunato,
 * 14 Dec), around the one search the bar holds.
 */
const Bar = () => {
  const search = useSiteSearch()
  return (
    <>
      <SiteSearchButton place="pill" onClick={search.show} />
      <SiteSearchButton place="bar" onClick={search.show} />
      {search.dialog}
    </>
  )
}

/** ⌘K on a Mac, Ctrl K elsewhere, as site-search.tsx tells them apart. */
const shortcut = () =>
  /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)
    ? { key: 'k', metaKey: true }
    : { key: 'k', ctrlKey: true }

describe('useSiteSearch', () => {
  it('opens the one dialog from either magnifier', async () => {
    renderWithProviders(<Bar />)
    const [pill, bar] = screen.getAllByRole('button', { name: 'Search' })

    await userEvent.click(pill)
    expect(await screen.findAllByRole('dialog')).toHaveLength(1)
    await userEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).toBeNull()

    await userEvent.click(bar)
    expect(await screen.findAllByRole('dialog')).toHaveLength(1)
  })

  it('hears the shortcut once, however many magnifiers there are', async () => {
    renderWithProviders(<Bar />)

    fireEvent.keyDown(window, shortcut())
    expect(await screen.findAllByRole('dialog')).toHaveLength(1)
    fireEvent.keyDown(window, shortcut())
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})
