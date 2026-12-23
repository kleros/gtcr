import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useDuplicateEntry } from './duplicate-entry'

const { request } = vi.hoisted(() => ({ request: vi.fn() }))
vi.mock('utils/indexer-request', () => ({ request }))

const LIST = '0xEE1502e29795Ef6C2D60F8D7120596abE3baD990'
const MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
const EVM = 'eip155:1:0xdAC17F958D2ee523a2206206994597C13D831ec7'

const listed = {
  itemID: '0xentry',
  status: 'Registered',
  key0: `solana:4sGjMW1sUnHzSxGspuhpqLDx6wiyjNtZ:${MINT}`,
  key1: 'USD Coin',
}

/** Looks an entry up by its address and name, as the form does. */
const lookUp = (address: string, name: string) =>
  renderHook(
    () =>
      useDuplicateEntry({
        check: { kind: 'standard', tcrAddress: LIST },
        chainId: 100,
        values: [address, name],
      }),
    {
      wrapper: ({ children }: { children: React.ReactNode }) => (
        <QueryClientProvider client={new QueryClient()}>
          {children}
        </QueryClientProvider>
      ),
    },
  )

describe('useDuplicateEntry', () => {
  beforeEach(() => {
    request.mockResolvedValue({ duplicates: [listed], full: [listed] })
  })

  it("finds a Solana address listed under the network's older id", async () => {
    const { result } = lookUp(
      `solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp:${MINT}`,
      'USD Coin',
    )

    await waitFor(() =>
      expect(result.current).toEqual({
        itemID: '0xentry',
        status: 'Registered',
        allMatch: true,
      }),
    )
    const { where, whereAll } = request.mock.calls[0][0].variables
    expect(where.key0).toEqual({ _ilike: `solana:%:${MINT}` })
    expect(whereAll.key0).toEqual(where.key0)
  })

  it('looks for any other address on its own network only', async () => {
    lookUp(EVM, 'Tether')

    await waitFor(() => expect(request).toHaveBeenCalled())
    expect(request.mock.calls[0][0].variables.where.key0).toEqual({
      _ilike: EVM,
    })
  })
})
