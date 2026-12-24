import React from 'react'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from 'test/render'
import AppBar from './app-bar'

vi.mock('hooks/use-web3-context', () => ({
  useWeb3Context: () => ({ active: false, account: null, networkId: 100 }),
}))
vi.mock('@reown/appkit/react', () => ({
  useAppKit: () => ({ open: () => undefined }),
}))
vi.mock('bootstrap/app-router', () => ({ warmFactory: () => undefined }))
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
 * The app bar's search (Fortunato, 14 Dec): a magnifier first in the pill,
 * one in the bar for phones, both opening the one dialog the bar holds.
 * jsdom applies no media queries, so both magnifiers are in the document.
 */
const magnifiers = () => {
  const all = screen.getAllByRole('button', { name: 'Search', hidden: true })
  const pill = all.find((button) => button.closest('nav'))
  const bar = all.find((button) => !button.closest('nav'))
  if (!pill || !bar) throw new Error('A magnifier is missing')
  return { all, pill, bar }
}

/** ⌘K on a Mac, Ctrl K elsewhere, as site-search.tsx tells them apart. */
const shortcut = () =>
  /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)
    ? { key: 'k', metaKey: true }
    : { key: 'k', ctrlKey: true }

/** Lays out an element, or not: jsdom lays out nothing by itself. */
const drawn = (element: HTMLElement, shown: boolean) =>
  vi
    .spyOn(element, 'getClientRects')
    .mockReturnValue(
      (shown ? [new DOMRect(0, 0, 38, 38)] : []) as unknown as DOMRectList,
    )

describe('AppBar search', () => {
  it('has a magnifier in the pill and one in the bar, opening one dialog', async () => {
    renderWithProviders(<AppBar />)
    const { all, pill, bar } = magnifiers()
    expect(all).toHaveLength(2)

    fireEvent.click(pill)
    expect(await screen.findAllByRole('dialog')).toHaveLength(1)
    await userEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).toBeNull()

    fireEvent.click(bar)
    expect(await screen.findAllByRole('dialog')).toHaveLength(1)
  })

  it('hears the shortcut once', async () => {
    renderWithProviders(<AppBar />)

    fireEvent.keyDown(window, shortcut())
    expect(await screen.findAllByRole('dialog')).toHaveLength(1)
    fireEvent.keyDown(window, shortcut())
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('gives focus to the magnifier shown when the opener was hidden meanwhile', async () => {
    renderWithProviders(<AppBar />)
    const { pill, bar } = magnifiers()
    pill.focus()
    fireEvent.click(pill)
    await screen.findByRole('dialog')

    // The bar narrowed past 900px while the dialog was open.
    drawn(pill, false)
    drawn(bar, true)
    await userEvent.click(screen.getByRole('button', { name: 'Close' }))

    await waitFor(() => expect(bar).toHaveFocus())
  })
})

/*
 * Phones fold the navigation, the theme and the help under one button. jsdom
 * applies no media queries, so that button and its panel count as hidden.
 */
describe('AppBar on a phone', () => {
  /** Opens the menu; its panel is the button's neighbour (ui/Dropdown). */
  const openMenu = () => {
    const button = screen.getByRole('button', {
      name: 'Open menu',
      hidden: true,
    })
    fireEvent.click(button)
    const panel = button.nextElementSibling
    if (!(panel instanceof HTMLElement)) throw new Error('No menu')
    expect(panel).toHaveAttribute('aria-hidden', 'false')
    return panel
  }
  const link = (panel: HTMLElement, name: string) =>
    within(panel).getByRole('link', { name, hidden: true })

  it('names the site beside its logo', () => {
    renderWithProviders(<AppBar />)
    const home = screen.getByRole('link', { name: 'Kleros Curate, dashboard' })
    expect(home).toHaveTextContent('Curate')
    expect(home.querySelector('svg')).toBeInTheDocument()
  })

  it('marks the section the reader is in', () => {
    renderWithProviders(<AppBar />, { route: '/review' })
    const panel = openMenu()
    expect(link(panel, 'Review')).toHaveAttribute('aria-current', 'page')
    expect(link(panel, 'Browse')).not.toHaveAttribute('aria-current')
  })

  it('stays open while themes are tried', () => {
    renderWithProviders(<AppBar />)
    const panel = openMenu()
    const light = within(panel).getByRole('radio', {
      name: 'Light',
      hidden: true,
    })
    fireEvent.click(light)
    expect(light).toHaveAttribute('aria-checked', 'true')
    expect(panel).toHaveAttribute('aria-hidden', 'false')
  })

  it('leads to the guide, and closes on the way', () => {
    renderWithProviders(<AppBar />)
    const panel = openMenu()
    const guide = link(panel, 'How Curate works')
    expect(guide).toHaveAttribute('href', '/guide')
    fireEvent.click(guide)
    expect(panel).toHaveAttribute('aria-hidden', 'true')
  })
})
