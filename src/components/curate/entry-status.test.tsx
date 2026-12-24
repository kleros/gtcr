import React from 'react'
import { describe, expect, it } from 'vitest'
import { renderWithProviders } from 'test/render'
import { EntryStatus, shareLeft, type EntryStatusView } from './entry-status'

const HOUR = 3600
const now = 1_000 * HOUR
const running: EntryStatusView = {
  tone: 'window',
  label: 'Submitted',
  windowStart: now - 21 * HOUR,
  deadline: now + 63 * HOUR,
  deadlineVerb: 'to challenge',
}

describe('shareLeft', () => {
  it('is what is left of the period, from all of it down to nothing', () => {
    expect(shareLeft(running, now)).toBe(0.75)
    expect(shareLeft(running, now - 21 * HOUR)).toBe(1)
    // A clock behind the chain's does not draw more than a whole ring.
    expect(shareLeft(running, now - 40 * HOUR)).toBe(1)
  })

  it('is none once it has passed, or where its start is not known', () => {
    expect(shareLeft(running, now + 63 * HOUR)).toBeUndefined()
    expect(
      shareLeft({ ...running, windowStart: undefined }, now),
    ).toBeUndefined()
    expect(shareLeft({ tone: 'off', label: 'Rejected' }, now)).toBeUndefined()
  })
})

describe('EntryStatus', () => {
  it('draws a ring only while a period runs', () => {
    const at = Math.floor(Date.now() / 1000)
    const { container, unmount } = renderWithProviders(
      <EntryStatus
        now={at}
        status={{ ...running, windowStart: at - HOUR, deadline: at + HOUR }}
      />,
    )
    expect(container.querySelectorAll('circle')).toHaveLength(2)
    unmount()
    const listed = renderWithProviders(
      <EntryStatus
        now={at}
        status={{ tone: 'registered', label: 'Registered' }}
      />,
    )
    expect(listed.container.querySelector('circle')).toBeNull()
  })
})
