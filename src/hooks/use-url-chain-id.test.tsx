import React from 'react'
import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderWithProviders } from 'test/render'
import useUrlChainId, { PageChainProvider } from './use-url-chain-id'

const Chain = () => <output>{String(useUrlChainId())}</output>
const chainAt = (route: string, page?: number) => {
  renderWithProviders(
    page ? (
      <PageChainProvider value={page}>
        <Chain />
      </PageChainProvider>
    ) : (
      <Chain />
    ),
    { route },
  )
  return screen.getByRole('status').textContent
}

describe('useUrlChainId', () => {
  it.each([
    ['/tcr/100/0xabc/0xdef', '100'],
    ['/factory/11155111', '11155111'],
    ['/factory-permanent/1', '1'],
    ['/launch/100', '100'],
    ['/review', 'null'],
    ['/address/0xabc', 'null'],
  ])('%s is on chain %s', (route, chain) => {
    expect(chainAt(route)).toBe(chain)
  })

  it('follows the entry on screen where the address names no chain', () => {
    expect(chainAt('/review?entry=1/0xa/0xb', 1)).toBe('1')
  })
})
