import React from 'react'
import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderWithProviders } from 'test/render'
import { withFilters, type ListView } from './list-views'
import { ViewTabs } from './view-tabs'

const VIEWS: ListView[] = [
  { key: 'all', label: 'All', filters: [], count: 7475 },
  {
    key: 'open',
    label: 'Open to challenge',
    filters: ['submitted', 'removalRequested'],
    tone: 'window',
    count: 71,
  },
  {
    key: 'court',
    label: 'In court',
    filters: ['challengedSubmissions'],
    tone: 'contested',
    count: 0,
  },
  {
    key: 'disputed',
    label: 'Previously disputed',
    filters: ['disputedBefore'],
    count: 1000,
    capped: true,
  },
  { key: 'other', label: 'Other', filters: ['x'] },
]

const tabs = (search = '', current = 'all') =>
  renderWithProviders(
    <ViewTabs
      views={VIEWS}
      current={current}
      searchOf={(view) => withFilters(search, VIEWS, view.filters)}
    />,
    { route: `/tcr/100/0x01${search}` },
  )

describe('ViewTabs', () => {
  it('gives each view its count, and the link that opens it', () => {
    tabs('?q=usdc&page=4')
    expect(screen.getByRole('link', { name: 'All 7,475' })).toHaveAttribute(
      'href',
      '/tcr/100/0x01?q=usdc',
    )
    expect(
      screen.getByRole('link', { name: 'Open to challenge 71' }),
    ).toHaveAttribute(
      'href',
      '/tcr/100/0x01?q=usdc&submitted=true&removalRequested=true',
    )
  })

  it('marks the current view, and only that one', () => {
    tabs('?submitted=true', 'open')
    const current = screen
      .getAllByRole('link')
      .filter((link) => link.getAttribute('aria-current') === 'true')
    expect(current).toHaveLength(1)
    expect(current[0]).toHaveTextContent('Open to challenge')
  })

  it('shows no figure it does not know, and a floor as a floor', () => {
    tabs()
    expect(screen.getByRole('link', { name: 'Other' })).toHaveTextContent(
      /^Other$/,
    )
    expect(
      screen.getByRole('link', { name: 'Previously disputed 1,000+' }),
    ).toBeInTheDocument()
  })

  it('leaves the status colour out where there is nothing to see', () => {
    tabs()
    const dot = (name: string) =>
      within(screen.getByRole('link', { name }))
        .getByText(name.replace(/ [\d,+]+$/, ''), { exact: false })
        .querySelector('[aria-hidden]')
    expect(dot('Open to challenge 71')).not.toBeNull()
    expect(dot('In court 0')).toBeNull()
  })

  it('keeps a place for a count on its way, and draws a view’s own mark', () => {
    renderWithProviders(
      <ViewTabs
        label="Which lists"
        views={[
          {
            key: 'verified',
            label: 'Kleros Verified',
            filters: [],
            icon: <svg data-testid="seal" />,
          },
          { key: 'all', label: 'All', filters: [], count: 183 },
        ]}
        current="all"
        searchOf={(view) => `trust=${view.key}`}
        counting
      />,
    )
    const [verified, all] = within(
      screen.getByRole('navigation', { name: 'Which lists' }),
    ).getAllByRole('link')
    expect(within(verified).getByTestId('seal')).toBeInTheDocument()
    expect(verified.querySelector('div')).not.toBeNull()
    expect(all.querySelector('div')).toBeNull()
    expect(all).toHaveTextContent('All183')
  })
})
