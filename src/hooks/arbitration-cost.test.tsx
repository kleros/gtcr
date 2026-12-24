import { renderHook, waitFor } from '@testing-library/react'
import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'
import useArbitrationCost from './arbitration-cost'

const ARBITRATOR = '0x9C1dA9A04925bDfDedf0f6421bC7EEa8305F9002'
const EXTRA_DATA = `0x${'0'.repeat(63)}1${'0'.repeat(63)}3`

/** A chain that answers every read with 5. */
const chain = () => ({
  _isProvider: true,
  resolveName: vi.fn(async (name: string) => name),
  call: vi.fn(async () => `0x${'5'.padStart(64, '0')}`),
})

const ask = (first: { address?: string }, library: ReturnType<typeof chain>) =>
  renderHook(
    ({ address }: { address?: string }) =>
      useArbitrationCost({
        address,
        arbitratorExtraData: EXTRA_DATA,
        library: library as unknown as EthersLibrary,
      }),
    {
      initialProps: first,
      wrapper: ({ children }) => (
        <QueryClientProvider
          client={
            new QueryClient({ defaultOptions: { queries: { retry: false } } })
          }
        >
          {children}
        </QueryClientProvider>
      ),
    },
  )

describe('useArbitrationCost', () => {
  // A list's deposits are made of this figure: a wait for typing that never
  // was kept them blank for a second on every visit.
  it('asks at once for a list’s arbitrator, which nobody is typing', async () => {
    const library = chain()
    const started = Date.now()
    const { result } = ask({ address: ARBITRATOR }, library)
    await waitFor(() =>
      expect(result.current.arbitrationCost?.toNumber()).toBe(5),
    )
    expect(Date.now() - started).toBeLessThan(900)
  })

  it('asks nothing about an address that is not whole yet', async () => {
    const library = chain()
    const { rerender } = ask({ address: undefined }, library)
    rerender({ address: ARBITRATOR.slice(0, 12) })
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(library.call).not.toHaveBeenCalled()
  })
})
