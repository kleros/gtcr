import React from 'react'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from 'test/render'
import AppMenu from './app-menu'

vi.mock('./launch-chain', () => ({ useLaunchChainId: () => 100 }))
vi.mock('bootstrap/app-router', () => ({ warmFactory: () => undefined }))

/*
 * The navigation pill (Fortunato, 14 Dec): the search's magnifier is its
 * first item, and never the lit current section.
 */
describe('AppMenu', () => {
  it('puts the search first in the pill, never as the current section', () => {
    renderWithProviders(<AppMenu onSearch={() => undefined} />, { route: '/' })
    const nav = screen.getByRole('navigation', { name: 'Main' })
    const search = within(nav).getByRole('button', { name: 'Search' })

    expect(nav.querySelector('a, button')).toBe(search)
    expect(search).not.toHaveAttribute('aria-current')
    expect(
      within(nav).getByRole('link', { name: 'Dashboard' }),
    ).toHaveAttribute('aria-current', 'page')
  })

  it('opens the search from the pill', async () => {
    const onSearch = vi.fn()
    renderWithProviders(<AppMenu onSearch={onSearch} />, { route: '/browse' })

    await userEvent.click(screen.getByRole('button', { name: 'Search' }))

    expect(onSearch).toHaveBeenCalledTimes(1)
  })
})
