import React from 'react'
import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from 'test/render'
import { clickOf } from 'utils/analytics-click'
import { CONTRACT_STATUS } from 'utils/permanent-item-status'
import RequestTimelines from './permanent-request-timelines'

vi.mock('hooks/ethers-adapters', () => ({ useEthersProvider: () => undefined }))

describe('the history of a Stake entry', () => {
  // Few of a list's entries came in on the same dates.
  it('has dates on its toggles, so clicks on them are not counted', () => {
    renderWithProviders(
      <RequestTimelines
        item={{
          status: CONTRACT_STATUS.ABSENT,
          disputed: false,
          data: '',
          submissions: [{ createdAt: '1753401600', finishedAt: '1753488000' }],
        }}
      />,
    )
    const toggle = screen.getByRole('button', { name: /1st submission/ })
    expect(toggle).toHaveTextContent('Jul 2025')
    expect(clickOf(toggle)).toBeUndefined()
  })
})
