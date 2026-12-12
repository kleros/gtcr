import React from 'react'
import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from 'test/render'
import { RegistryHeader } from './registry-header'

/*
 * The header's main action. A badges list takes no entries, and which kind
 * a Standard list is comes with its metadata: until then the button's place
 * is held, so a Submit button never shows and then goes.
 */

type Props = React.ComponentProps<typeof RegistryHeader>

const header = (props: Partial<Props>) =>
  renderWithProviders(
    <RegistryHeader
      title="Tokens"
      address="0x1111111111111111111111111111111111111111"
      chainId={100}
      kind="standard"
      itemName="token"
      primaryLabel="Submit token"
      stats={[]}
      parameters={[]}
      explainerId="how"
      explainerHeading="How it works"
      explainerSteps={[]}
      {...props}
    />,
  )

describe('RegistryHeader: the main action', () => {
  it('holds its place, with nothing to press, while the kind is read', () => {
    header({ primaryPending: true, onPrimary: vi.fn() })
    expect(screen.queryByRole('button', { name: /Submit token/ })).toBeNull()
    expect(screen.queryByText(/A deposit, not a fee/)).toBeNull()
  })

  it('offers the submit button, with its note, on a list that takes entries', () => {
    header({ onPrimary: vi.fn() })
    expect(
      screen.getByRole('button', { name: /Submit token/ }),
    ).toBeInTheDocument()
    expect(screen.getByText(/A deposit, not a fee/)).toBeInTheDocument()
  })

  it('says why there is no button on a badges list', () => {
    header({ depositNote: 'Badges are retired.' })
    expect(screen.queryByRole('button', { name: /Submit token/ })).toBeNull()
    expect(screen.getByText('Badges are retired.')).toBeInTheDocument()
  })
})

describe('RegistryHeader: Export CSV', () => {
  it('shows no export where the page offers none', () => {
    header({})
    expect(screen.queryByRole('button', { name: /Export/ })).toBeNull()
  })

  it('offers the export among the quiet actions', async () => {
    const onExport = vi.fn()
    header({ onExport })
    screen.getByRole('button', { name: 'Export CSV' }).click()
    expect(onExport).toHaveBeenCalledTimes(1)
  })

  it('waits, and says so, while an export runs, keeping focus', () => {
    const onExport = vi.fn()
    header({ onExport, exporting: true })
    const button = screen.getByRole('button', { name: 'Exporting…' })
    button.focus()
    button.click()
    expect(onExport).not.toHaveBeenCalled()
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(button).toHaveAttribute('aria-busy', 'true')
    // Not disabled: a disabled button would drop the keyboard's focus.
    expect(button).not.toBeDisabled()
    expect(button).toHaveFocus()
  })
})
