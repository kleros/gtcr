import React from 'react'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from 'test/render'
import { RegistryToolbar } from './registry-toolbar'

const Toolbar = ({
  networks,
  onExport,
  exporting,
  exportPending,
  status,
}: {
  networks?: string[]
  onExport?: () => void
  exporting?: boolean
  exportPending?: boolean
  /** The status chosen, if not All. */
  status?: string
}) => (
  <RegistryToolbar
    search=""
    onSearch={() => {}}
    placeholder="Search entries"
    chips={[
      {
        key: 'registered',
        label: 'Registered',
        checked: status === 'registered',
      },
      {
        key: 'challengedSubmissions',
        label: 'Challenged submissions',
        checked: status === 'challengedSubmissions',
      },
    ]}
    onStatusChange={() => {}}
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
    networks={networks}
    onNetworkToggle={networks ? () => {} : undefined}
    onExport={onExport}
    exporting={exporting}
    exportPending={exportPending}
  />
)

/** The window as wide or as narrow as the toolbar's three-line layout. */
const narrowWindow = (narrow: boolean) =>
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: narrow && query.includes('max-width: 720px'),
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
    const labelledBy = el.getAttribute('aria-labelledby')
    const labelledByEl =
      labelledBy && document.querySelector(`[id="${labelledBy}"]`)
    names.push(
      el.getAttribute('aria-label') ??
        (labelledByEl ? spokenText(labelledByEl) : spokenText(el)),
    )
  }
  return names.map((name) => name.trim())
}

describe('RegistryToolbar', () => {
  it('tabs in the drawn order on a wide screen: the switch before the sort', async () => {
    narrowWindow(false)
    renderWithProviders(<Toolbar />)
    expect(await tabOrder(5)).toEqual([
      'Search entries',
      expect.stringMatching(/^Status/),
      'Hide sensitive content',
      'Newest',
      'Table',
    ])
  })

  it('tabs line by line on a phone: the sort and the layout, then the switch', async () => {
    // Narrow: search / status / sort, layout / switch.
    narrowWindow(true)
    renderWithProviders(<Toolbar />)
    expect(await tabOrder(5)).toEqual([
      'Search entries',
      expect.stringMatching(/^Status/),
      'Newest',
      'Table',
      'Hide sensitive content',
    ])
  })
})

describe('RegistryToolbar: Export CSV', () => {
  it('shows no export where the page offers none', () => {
    narrowWindow(false)
    renderWithProviders(<Toolbar />)
    expect(screen.queryByRole('button', { name: /Export/ })).toBeNull()
  })

  it('sits next to the filters on a wide screen, after the network menu', async () => {
    narrowWindow(false)
    renderWithProviders(<Toolbar networks={[]} onExport={() => {}} />)
    expect(await tabOrder(7)).toEqual([
      'Search entries',
      expect.stringMatching(/^Status/),
      expect.stringMatching(/^Network/),
      'Export CSV',
      'Hide sensitive content',
      'Newest',
      'Table',
    ])
  })

  it("ends the switch's line on a phone", async () => {
    // Narrow: search / status / sort, layout / switch, export.
    narrowWindow(true)
    renderWithProviders(<Toolbar onExport={() => {}} />)
    expect(await tabOrder(6)).toEqual([
      'Search entries',
      expect.stringMatching(/^Status/),
      'Newest',
      'Table',
      'Hide sensitive content',
      'Export CSV',
    ])
  })

  it("ends the switch's line on a phone with a network menu too", async () => {
    // Narrow: search / status, network / sort, layout / switch, export.
    narrowWindow(true)
    renderWithProviders(<Toolbar networks={[]} onExport={() => {}} />)
    expect(await tabOrder(7)).toEqual([
      'Search entries',
      expect.stringMatching(/^Status/),
      expect.stringMatching(/^Network/),
      'Newest',
      'Table',
      'Hide sensitive content',
      'Export CSV',
    ])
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

  it.each([
    ['a wide screen', false],
    ['a phone', true],
  ])(
    'keeps focus when the network menu arrives with the columns, on %s',
    (_screen, narrow) => {
      narrowWindow(narrow)
      const { rerender } = renderWithProviders(
        <Toolbar onExport={() => {}} exportPending />,
      )
      const button = screen.getByRole('button', { name: 'Export CSV' })
      button.focus()
      rerender(<Toolbar onExport={() => {}} networks={[]} />)
      expect(screen.getByRole('combobox', { name: /^Network/ })).toBeTruthy()
      expect(screen.getByRole('button', { name: 'Export CSV' })).toBe(button)
      expect(button).toHaveFocus()
    },
  )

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

/*
 * The controls' widths as a browser lays them out, by their place in the
 * bar: search, status, network, export, the space, switch, sort, layout.
 * jsdom lays nothing out, so the toolbar's measure reads these.
 */
const layOut = (barWidth: number, widths: number[], cutValue = 0) => {
  const widthOf = (el: HTMLElement) => {
    if (el.getAttribute('role') === 'region') return barWidth
    const bar = el.parentElement
    if (bar?.getAttribute('role') !== 'region') return 0
    return widths[[...bar.children].indexOf(el)] ?? 0
  }
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(
    function (this: HTMLElement) {
      return widthOf(this)
    },
  )
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: HTMLElement) {
      return { width: widthOf(this) } as DOMRect
    },
  )
  // Each menu's value 100px wide, the status menu's cut short by
  // `cutValue` pixels.
  vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(
    function (this: HTMLElement) {
      if (this.dataset.part !== 'value') return 0
      const status = this.closest('[aria-label^="Status"]')
      return 100 + (status ? cutValue : 0)
    },
  )
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(
    function (this: HTMLElement) {
      return this.dataset.part === 'value' ? 100 : 0
    },
  )
}

const lines = () =>
  screen.getByRole('region', { name: 'Filters' }).getAttribute('data-lines')

describe('RegistryToolbar: how many lines', () => {
  afterEach(() => vi.restoreAllMocks())

  // Kleros Tokens' controls, as laid out at 1440px: search (its least is
  // counted), status, network, export, the space, switch, sort, layout.
  const controls = (status: number, network = 124) => [
    0,
    status,
    network,
    119,
    0,
    184,
    151,
    175,
  ]

  it('takes one line where every control fits whole, the search at 220px', () => {
    narrowWindow(false)
    // 220 + 112 + 124 + 119 + 184 + 151 + 175 and seven gaps: 1155px.
    layOut(1232, controls(112))
    renderWithProviders(<Toolbar networks={[]} onExport={() => {}} />)
    expect(lines()).toBe('1')
  })

  it('takes two lines rather than cut a long choice short', () => {
    narrowWindow(false)
    layOut(1232, controls(112))
    const { rerender } = renderWithProviders(
      <Toolbar networks={[]} onExport={() => {}} />,
    )
    expect(lines()).toBe('1')
    // "Challenged submissions": 1305px, more than the line.
    layOut(1232, controls(262))
    rerender(
      <Toolbar
        networks={[]}
        onExport={() => {}}
        status="challengedSubmissions"
      />,
    )
    expect(lines()).toBe('2')
  })

  it('counts a menu that more lines cut short at its full width, so it stays', () => {
    narrowWindow(false)
    // On two lines of a narrower bar the status menu is 150px, its value
    // short by 112px: 262px whole, which one line of 1240px cannot hold.
    layOut(1240, controls(150), 112)
    renderWithProviders(
      <Toolbar
        networks={[]}
        onExport={() => {}}
        status="challengedSubmissions"
      />,
    )
    expect(lines()).toBe('2')
  })

  it('puts the search on a line of its own where the filters need it, on a narrow tablet', () => {
    narrowWindow(false)
    // 721px: the filters' line would leave the search under 220px.
    layOut(689, controls(262, 236))
    renderWithProviders(
      <Toolbar
        networks={['eip155:56']}
        onExport={() => {}}
        status="challengedSubmissions"
      />,
    )
    expect(lines()).toBe('3')
  })

  it('keeps three lines until the bar is laid out', () => {
    narrowWindow(false)
    layOut(0, controls(112))
    renderWithProviders(<Toolbar networks={[]} onExport={() => {}} />)
    expect(lines()).toBe('3')
  })

  it('counts no lines on a phone, whose lines follow the page order', () => {
    narrowWindow(true)
    layOut(358, controls(112))
    renderWithProviders(<Toolbar networks={[]} onExport={() => {}} />)
    expect(lines()).toBeNull()
  })

  it('holds its lines while a menu is open, and settles once it closes', async () => {
    const user = userEvent.setup()
    narrowWindow(false)
    layOut(1232, controls(112))
    const { rerender } = renderWithProviders(
      <Toolbar networks={[]} onExport={() => {}} />,
    )
    expect(lines()).toBe('1')
    await user.click(screen.getByRole('combobox', { name: /^Network/ }))
    // A network ticked in the open menu: "Ethereum Mainnet" would want a
    // second line (1269px), which would move the menu from its panel.
    layOut(1232, controls(112, 238))
    rerender(<Toolbar networks={['eip155:1']} onExport={() => {}} />)
    expect(screen.getByRole('listbox')).toBeInTheDocument()
    expect(lines()).toBe('1')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    await waitFor(() => expect(lines()).toBe('2'))
  })

  it('counts its lines again, a menu open or not, when its own width changes', async () => {
    const user = userEvent.setup()
    narrowWindow(false)
    layOut(1232, controls(112))
    const { rerender } = renderWithProviders(
      <Toolbar networks={[]} onExport={() => {}} />,
    )
    await user.click(screen.getByRole('combobox', { name: /^Status/ }))
    // A narrower window: 1155px of controls on a 1100px bar.
    layOut(1100, controls(112))
    rerender(<Toolbar networks={[]} onExport={() => {}} />)
    expect(screen.getByRole('listbox')).toBeInTheDocument()
    expect(lines()).toBe('2')
  })
})
