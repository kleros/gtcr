import React from 'react'
import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { READ_LISTS } from 'config/list-readers'
import { VERIFIED_LIST_OF_LISTS_ADDRESSES } from 'config/list-of-lists'
import type { DashboardRegistry } from 'pages/dashboard/types'
import { renderWithProviders } from 'test/render'
import { SubmitChooser, listsToSubmitTo } from './submit-chooser'

const NOW = 1_800_000_000
const DAY = 86_400
const TAGS = READ_LISTS[0].address

const list = (
  address: string,
  title: string,
  more: Partial<DashboardRegistry> = {},
) =>
  ({
    id: `100-${address}`,
    address,
    chainId: 100,
    kind: 'standard',
    title,
    itemCount: 10,
    lastActivityAt: NOW - DAY,
    trustStatus: 'verified',
    ...more,
  }) as DashboardRegistry

const OTHER = `0x${'1'.repeat(40)}`
const LISTS = [
  list(OTHER, 'Markets'),
  list(TAGS, 'Address Tags', { itemCount: 99, description: 'Names.' }),
  list(`0x${'2'.repeat(40)}`, 'Quiet', { lastActivityAt: NOW - 200 * DAY }),
  list(`0x${'3'.repeat(40)}`, 'Anyone’s', { trustStatus: 'unverified' }),
  list(
    Object.values(VERIFIED_LIST_OF_LISTS_ADDRESSES)[1] as string,
    'Verified Registries',
  ),
]

const titles = (lists: DashboardRegistry[]) => lists.map(({ title }) => title)

describe('the lists a submission is offered', () => {
  it('are verified, in use, and not the list of lists, the busiest first', () => {
    const lists = LISTS.filter(({ title }) => title !== 'Verified Registries')
    expect(titles(listsToSubmitTo(lists, NOW))).toEqual([
      'Address Tags',
      'Markets',
    ])
  })

  it('are only those about contracts when it is about an address', () => {
    expect(titles(listsToSubmitTo(LISTS, NOW, true))).toEqual(['Address Tags'])
  })

  it('open their own submit page, with the address filled in', () => {
    renderWithProviders(
      <SubmitChooser
        open
        onClose={vi.fn()}
        lists={LISTS}
        now={NOW}
        richAddress={`eip155:8453:${OTHER}`}
      />,
    )
    const link = screen.getByRole('link', { name: /Address Tags/ })
    expect(link).toHaveTextContent('Names.')
    expect(link).toHaveTextContent('Read by Etherscan, Blockscout and MetaMask')
    const url = new URL(link.getAttribute('href')!, 'https://curate.test')
    expect(url.pathname).toBe(`/tcr/100/${TAGS}/submit`)
    expect(url.searchParams.get('v0')).toBe(`eip155:8453:${OTHER}`)
  })
})
