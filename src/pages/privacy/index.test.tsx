/**
 * @vitest-environment jsdom
 * @vitest-environment-options { "url": "https://curate.kleros.io/privacy" }
 */
import React from 'react'
import { fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from 'test/render'
import { setAnalyticsOff } from 'utils/analytics'
import { clickOf } from 'utils/analytics-click'
import Privacy from '.'

/*
 * The switch, against the real wrapper (utils/analytics.ts): it must say
 * what holds, and turn it.
 */

const OFF_KEY = 'curate-analytics-off'
const signals = navigator as unknown as Record<string, unknown>

const open = () => {
  renderWithProviders(<Privacy />, { route: '/privacy' })
  return screen.getByRole('switch', { name: 'Count my visits' })
}

beforeEach(() => {
  vi.stubEnv('REACT_APP_POSTHOG_KEY', 'phc_test')
})
afterEach(() => {
  delete signals.globalPrivacyControl
  setAnalyticsOff(false)
})

describe('Privacy: the switch', () => {
  it('turns counting off and on again, and says which', async () => {
    const user = userEvent.setup()
    const counting = open()
    expect(counting).toBeChecked()
    expect(counting).toHaveAccessibleDescription(/^On\./)

    await user.click(counting)
    expect(counting).not.toBeChecked()
    expect(counting).toHaveAccessibleDescription(/^Off\. Visits from this/)
    expect(localStorage.getItem(OFF_KEY)).toBe('1')

    await user.click(counting)
    expect(counting).toBeChecked()
    expect(localStorage.getItem(OFF_KEY)).toBeNull()
  })

  it('opens as it was left, and follows another tab', () => {
    localStorage.setItem(OFF_KEY, '1')
    const counting = open()
    expect(counting).not.toBeChecked()

    localStorage.removeItem(OFF_KEY)
    fireEvent(window, new StorageEvent('storage', { key: OFF_KEY }))
    expect(counting).toBeChecked()
  })

  it('is off for good where the browser asks not to be tracked', () => {
    signals.globalPrivacyControl = true
    const counting = open()

    expect(counting).not.toBeChecked()
    expect(counting).toBeDisabled()
    expect(counting).toHaveAccessibleDescription(/asks sites not to track/)
  })

  it('says so when the browser would not keep the choice', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError')
    })
    const counting = open()
    expect(screen.getByText(/choice is kept in this browser/)).toBeVisible()
    await userEvent.setup().click(counting)

    expect(counting).not.toBeChecked()
    expect(counting).toHaveAccessibleDescription(/this visit is not counted/)
    expect(screen.queryByText(/choice is kept/)).not.toBeInTheDocument()
  })

  it('claims nothing where nothing is counted, and still takes a no', async () => {
    vi.stubEnv('REACT_APP_POSTHOG_KEY', '')
    const counting = open()
    expect(counting).toHaveAccessibleDescription(/not counting visits/)

    await userEvent.setup().click(counting)
    expect(counting).toHaveAccessibleDescription(/^Off\./)
    expect(localStorage.getItem(OFF_KEY)).toBe('1')
  })

  it('is not itself counted', () => {
    expect(clickOf(open())).toBeUndefined()
  })
})
