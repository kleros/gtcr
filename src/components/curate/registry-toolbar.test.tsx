import React, { useState } from 'react'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from 'test/render'
import { RegistryToolbar } from './registry-toolbar'

type Props = Partial<React.ComponentProps<typeof RegistryToolbar>>

const Toolbar = (props: Props) => (
  <RegistryToolbar
    search=""
    onSearch={() => {}}
    placeholder="Search entries"
    sort="newest"
    onSortChange={() => {}}
    layout="table"
    onLayoutChange={() => {}}
    layoutOptions={[
      { value: 'table', label: 'Table' },
      { value: 'cards', label: 'Cards' },
    ]}
    nsfwFilter={false}
    onNsfwChange={() => {}}
    sensitiveHint="Rejected entries stay covered."
    onNetworkToggle={props.networks ? () => {} : undefined}
    {...props}
  />
)

/** The window as wide or as narrow as the toolbar's phone layout. */
const narrowWindow = (narrow: boolean) => windowOf(narrow ? 390 : 1100)

const windowOf = (width: number) =>
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches:
      Number(/max-width: (\d+)px/.exec(query)?.[1] ?? 9999) >= width &&
      Number(/min-width: (\d+)px/.exec(query)?.[1] ?? 0) <= width,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))

/** An element's text as assistive tech reads it: hidden parts left out. */
const spokenText = (el: Element) => {
  const copy = el.cloneNode(true) as Element
  copy.querySelectorAll('[aria-hidden="true"]').forEach((node) => node.remove())
  return copy.textContent ?? ''
}

/** Each Tab stop, by its accessible name, from the start of the page. */
const tabOrder = async (stops: number) => {
  const user = userEvent.setup()
  const names: string[] = []
  for (let i = 0; i < stops; i++) {
    await user.tab()
    const el = document.activeElement as HTMLElement
    names.push(el.getAttribute('aria-label') ?? spokenText(el))
  }
  return names.map((name) => name.trim())
}

describe('RegistryToolbar: the order of its controls', () => {
  it('is the drawn one on a wide screen: what narrows the list, then how it shows', async () => {
    narrowWindow(false)
    renderWithProviders(<Toolbar networks={[]} onExport={() => {}} />)
    expect(await tabOrder(5)).toEqual([
      'Search entries',
      expect.stringMatching(/^Network/),
      'Export CSV',
      'Newest',
      'Display',
    ])
  })

  it('has the cover and the layout in the row itself where there is room', async () => {
    windowOf(1440)
    const onLayoutChange = vi.fn()
    const onNsfwChange = vi.fn()
    renderWithProviders(
      <Toolbar
        networks={[]}
        onExport={() => {}}
        onLayoutChange={onLayoutChange}
        onNsfwChange={onNsfwChange}
      />,
    )
    expect(screen.queryByRole('button', { name: 'Display' })).toBeNull()
    const cover = screen.getByRole('switch', { name: 'Hide sensitive content' })
    expect(cover).not.toBeChecked()
    await userEvent.click(cover)
    expect(onNsfwChange).toHaveBeenCalledWith(true)
    await userEvent.click(
      within(screen.getByRole('radiogroup', { name: 'Layout' })).getByRole(
        'radio',
        { name: 'Cards' },
      ),
    )
    expect(onLayoutChange).toHaveBeenCalledWith('cards')
  })

  it('is the drawn one on a phone, whose export waits in Display', async () => {
    narrowWindow(true)
    renderWithProviders(<Toolbar networks={[]} onExport={() => {}} />)
    expect(await tabOrder(4)).toEqual([
      'Search entries',
      expect.stringMatching(/^Network/),
      expect.stringMatching(/^Order/),
      'Display',
    ])
    expect(screen.queryByRole('button', { name: 'Export CSV' })).toBeNull()
  })
})

describe('RegistryToolbar: the search', () => {
  it('says how many it found, once it knows', () => {
    narrowWindow(false)
    const { rerender } = renderWithProviders(<Toolbar search="usdc" />)
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
    rerender(<Toolbar search="usdc" found={44} />)
    expect(screen.getByRole('status')).toHaveTextContent('44 found')
    rerender(<Toolbar search="usdc" found={100} foundCapped />)
    expect(screen.getByRole('status')).toHaveTextContent('100+ found')
    rerender(<Toolbar search="usdc" found={44} total={7475} />)
    expect(screen.getByRole('status')).toHaveTextContent('44 of 7,475 found')
  })

  it('clears in one press, and leaves the reader in the field', async () => {
    narrowWindow(false)
    const Page = () => {
      const [search, setSearch] = useState('usdc')
      return <Toolbar search={search} onSearch={setSearch} />
    }
    renderWithProviders(<Page />)
    await userEvent.click(
      screen.getByRole('button', { name: 'Clear the search' }),
    )
    const field = screen.getByRole('searchbox', { name: 'Search entries' })
    expect(field).toHaveValue('')
    expect(field).toHaveFocus()
    expect(
      screen.queryByRole('button', { name: 'Clear the search' }),
    ).toBeNull()
  })
})

describe('RegistryToolbar: submissions and removals', () => {
  it('splits a view that holds both, each with its count', async () => {
    narrowWindow(false)
    const onChange = vi.fn()
    renderWithProviders(
      <Toolbar
        requests={{ value: 'all', submissions: 69, removals: 2, onChange }}
      />,
    )
    await userEvent.click(screen.getByRole('combobox', { name: /^Requests/ }))
    await userEvent.click(screen.getByRole('option', { name: /Removals.*2/ }))
    expect(onChange).toHaveBeenCalledWith('removals')
  })

  it('is not there where a view holds one kind', () => {
    narrowWindow(false)
    renderWithProviders(<Toolbar />)
    expect(screen.queryByRole('combobox', { name: /^Requests/ })).toBeNull()
  })
})

describe('RegistryToolbar: the order', () => {
  it('names oldest first for what it means in this view', async () => {
    narrowWindow(false)
    const onSortChange = vi.fn()
    renderWithProviders(
      <Toolbar oldestLabel="Closing soonest" onSortChange={onSortChange} />,
    )
    const order = screen.getByRole('radiogroup', { name: 'Order' })
    await userEvent.click(
      within(order).getByRole('radio', { name: 'Closing soonest' }),
    )
    expect(onSortChange).toHaveBeenCalledWith('oldest')
  })
})

describe('RegistryToolbar: Display', () => {
  const open = async () => {
    const button = screen.getByRole('button', { name: 'Display' })
    await userEvent.click(button)
    return screen.findByRole('group', { name: 'Display' })
  }

  it('holds the layout and the cover over sensitive entries', async () => {
    narrowWindow(false)
    const onLayoutChange = vi.fn()
    const onNsfwChange = vi.fn()
    renderWithProviders(
      <Toolbar onLayoutChange={onLayoutChange} onNsfwChange={onNsfwChange} />,
    )
    const panel = await open()
    await userEvent.click(within(panel).getByRole('radio', { name: 'Cards' }))
    expect(onLayoutChange).toHaveBeenCalledWith('cards')
    const cover = within(panel).getByRole('switch', {
      name: 'Hide sensitive content',
    })
    expect(cover).toHaveAccessibleDescription('Rejected entries stay covered.')
    await userEvent.click(cover)
    expect(onNsfwChange).toHaveBeenCalledWith(true)
  })

  it('says whether it is open, and closes on Escape with the focus back', async () => {
    narrowWindow(false)
    renderWithProviders(<Toolbar />)
    const button = screen.getByRole('button', { name: 'Display' })
    expect(button).toHaveAttribute('aria-expanded', 'false')
    await open()
    expect(button).toHaveAttribute('aria-expanded', 'true')
    await userEvent.keyboard('{Escape}')
    await waitFor(() =>
      expect(button).toHaveAttribute('aria-expanded', 'false'),
    )
    expect(button).toHaveFocus()
  })

  it('holds the export on a phone', async () => {
    narrowWindow(true)
    const onExport = vi.fn()
    renderWithProviders(<Toolbar onExport={onExport} />)
    const panel = await open()
    await userEvent.click(
      within(panel).getByRole('button', { name: 'Export CSV' }),
    )
    expect(onExport).toHaveBeenCalledTimes(1)
  })
})

describe('RegistryToolbar: Export CSV', () => {
  it('shows no export where the page offers none', () => {
    narrowWindow(false)
    renderWithProviders(<Toolbar />)
    expect(screen.queryByRole('button', { name: /Export/ })).toBeNull()
  })

  it('exports on a press', async () => {
    narrowWindow(false)
    const onExport = vi.fn()
    renderWithProviders(<Toolbar onExport={onExport} />)
    await userEvent.click(screen.getByRole('button', { name: 'Export CSV' }))
    expect(onExport).toHaveBeenCalledTimes(1)
  })

  it('keeps focus when a press starts the export', () => {
    narrowWindow(false)
    const { rerender } = renderWithProviders(<Toolbar onExport={() => {}} />)
    const button = screen.getByRole('button', { name: 'Export CSV' })
    button.focus()
    rerender(<Toolbar onExport={() => {}} exporting />)
    // The same button, now busy: not a new one that the focus fell off.
    expect(screen.getByRole('button', { name: 'Exporting…' })).toBe(button)
    expect(button).toHaveFocus()
  })

  it('keeps focus when the network menu arrives with the columns', () => {
    narrowWindow(false)
    const { rerender } = renderWithProviders(
      <Toolbar onExport={() => {}} exportPending />,
    )
    const button = screen.getByRole('button', { name: 'Export CSV' })
    button.focus()
    rerender(<Toolbar onExport={() => {}} networks={[]} />)
    expect(screen.getByRole('combobox', { name: /^Network/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Export CSV' })).toBe(button)
    expect(button).toHaveFocus()
  })

  it('waits, and says so, while an export runs, keeping focus', async () => {
    narrowWindow(false)
    const onExport = vi.fn()
    renderWithProviders(<Toolbar onExport={onExport} exporting />)
    // Named by the label shown alone: the hidden one only holds the width.
    const button = screen.getByRole('button', { name: 'Exporting…' })
    button.focus()
    await userEvent.click(button)
    expect(onExport).not.toHaveBeenCalled()
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(button).toHaveAttribute('aria-busy', 'true')
    // Not disabled: a disabled button would drop the keyboard's focus.
    expect(button).not.toBeDisabled()
    expect(button).toHaveFocus()
  })

  it("shows, but waits, until the list's name and columns are in", async () => {
    narrowWindow(false)
    const onExport = vi.fn()
    renderWithProviders(<Toolbar onExport={onExport} exportPending />)
    // There from the first paint, so nothing moves when the list arrives.
    const button = screen.getByRole('button', { name: 'Export CSV' })
    await userEvent.click(button)
    expect(onExport).not.toHaveBeenCalled()
    expect(button).toHaveAttribute('aria-disabled', 'true')
    // Waiting for the list is not an export running.
    expect(button).not.toHaveAttribute('aria-busy', 'true')
    expect(button).not.toBeDisabled()
  })
})
