import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { track, type EventProps } from 'utils/analytics'
import useTrackView from './use-track-view'

vi.mock('utils/analytics', () => ({ track: vi.fn() }))

describe('useTrackView', () => {
  it('counts a page once it knows what it shows, and once only', () => {
    const { rerender } = renderHook(
      ({ kind, ready }: { kind: EventProps['kind']; ready: boolean }) =>
        useTrackView('list_viewed', { kind }, ready),
      { initialProps: { kind: 'standard', ready: false } },
    )
    expect(track).not.toHaveBeenCalled()

    rerender({ kind: 'stake', ready: true })
    rerender({ kind: 'stake', ready: true })
    rerender({ kind: 'stake', ready: false })
    rerender({ kind: 'stake', ready: true })

    expect(vi.mocked(track).mock.calls).toEqual([
      ['list_viewed', { kind: 'stake' }],
    ])
  })

  it('counts a page that is opened again', () => {
    renderHook(() => useTrackView('guide_opened')).unmount()
    renderHook(() => useTrackView('guide_opened'))

    expect(track).toHaveBeenCalledTimes(2)
  })
})
