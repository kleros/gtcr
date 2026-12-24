import React from 'react'
import { render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { track } from 'utils/analytics'
import CountWalletConnections from './count-wallet-connections'

const wallet = vi.hoisted(() => ({ status: 'disconnected' }))
vi.mock('wagmi', () => ({ useAccount: () => wallet }))
vi.mock('utils/analytics', () => ({ track: vi.fn() }))

/** Mounts it, then takes the wallet through each status in turn. */
const goThrough = (...statuses: string[]) => {
  wallet.status = statuses[0]
  const { rerender } = render(<CountWalletConnections />)
  for (const status of statuses.slice(1)) {
    wallet.status = status
    rerender(<CountWalletConnections />)
  }
}

/** What the events said, in order: did the wallet come back by itself? */
const reconnected = () =>
  vi.mocked(track).mock.calls.map(([name, props]) => {
    expect(name).toBe('wallet_connected')
    return props?.reconnected
  })

// The sequences wagmi went through in a real browser.
describe('CountWalletConnections', () => {
  it('counts a person connecting', () => {
    goThrough('connecting', 'disconnected', 'connecting', 'connected')
    expect(reconnected()).toEqual([false])
  })

  it.each([
    ['on a reload', ['reconnecting', 'connected']],
    ['when only the wallet remembers the site', ['connecting', 'connected']],
    ['before the page shows', ['connected']],
  ])('tells a wallet that comes back by itself apart: %s', (_, statuses) => {
    goThrough(...statuses)
    expect(reconnected()).toEqual([true])
  })

  it('counts each time, and says which it was', () => {
    goThrough(
      ...['reconnecting', 'connected', 'disconnected'],
      ...['connecting', 'connected', 'connecting', 'connected'],
      ...['reconnecting', 'connected'],
    )
    expect(reconnected()).toEqual([true, false, false, true])
  })

  it('counts neither a cancelled try nor a new render', () => {
    goThrough('disconnected', 'connecting', 'disconnected')
    expect(track).not.toHaveBeenCalled()

    goThrough('disconnected', 'connected', 'connected')
    expect(track).toHaveBeenCalledTimes(1)
  })
})
