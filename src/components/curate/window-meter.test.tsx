import React from 'react'
import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderWithProviders } from 'test/render'
import { WindowMeter, formatCountdown } from './window-meter'

const OPENED = Date.UTC(2026, 11, 24, 9, 25) / 1000
const CLOSES = Date.UTC(2026, 11, 27, 21, 25) / 1000
const DAY = 86_400

const meter = (props: Partial<React.ComponentProps<typeof WindowMeter>> = {}) =>
  renderWithProviders(
    <WindowMeter
      title="Challenge period"
      start={OPENED}
      end={CLOSES}
      now={OPENED + 21 * 3600}
      verb="left to challenge"
      {...props}
    />,
  )

describe('WindowMeter', () => {
  it('leads with the time left and fills with the time passed', () => {
    const { container } = meter()
    // 84 hours in all, 21 of them gone.
    expect(container.querySelector('.passed')).toHaveStyle({ width: '25%' })
    expect(screen.getByRole('group')).toHaveAccessibleName(
      /^Challenge period: 2d 15h left to challenge; opened .*closes /,
    )
    expect(screen.getByText('left to challenge')).toBeVisible()
  })

  it('says a window is over, with no time left beside it', () => {
    const { container } = meter({ now: CLOSES + 1, passedLabel: 'Closed' })
    expect(container.querySelector('.passed')).toHaveStyle({ width: '100%' })
    expect(screen.queryByText('left to challenge')).toBeNull()
    expect(screen.getAllByText('Closed').length).toBeGreaterThan(0)
  })

  it('counts to a deadline inside the window, marked on the bar and named', () => {
    const half = OPENED + (CLOSES - OPENED) / 2
    const { container } = meter({
      deadline: half,
      now: half - DAY,
      verb: 'left for the challenger to fund',
      ends: [
        { label: 'Challenger funds by', at: half, marker: true },
        { label: 'Submitter funds by', at: CLOSES },
      ],
    })
    expect(container.querySelector('.deadline')).toHaveStyle({ left: '50%' })
    expect(screen.getByRole('group')).toHaveAccessibleName(
      /: 1d 0h? ?left for|: 1d left for/,
    )
    expect(screen.getByText(/^Challenger funds by/)).toBeVisible()
    expect(screen.getByText('Submitter funds by')).toBeVisible()
  })
})

describe('formatCountdown', () => {
  it.each([
    [2 * DAY + 23 * 3600, '2d 23h'],
    [4 * 3600 + 12 * 60, '4h 12m'],
    [12 * 60 + 5, '12m 05s'],
    [45, '45s'],
    [-3, '0s'],
  ])('%d seconds reads "%s"', (seconds, text) =>
    expect(formatCountdown(seconds)).toBe(text),
  )
})
