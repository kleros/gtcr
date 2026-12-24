import { describe, expect, it } from 'vitest'
import { viewOf, withFilters, type ListView } from './list-views'

const VIEWS: ListView[] = [
  { key: 'all', label: 'All', filters: [] },
  { key: 'open', label: 'Open', filters: ['submitted', 'removalRequested'] },
  { key: 'registered', label: 'Registered', filters: ['registered'] },
]

const from = (search: string) => {
  const params = new URLSearchParams(search)
  const { view, filters, mixed } = viewOf(
    VIEWS,
    (filter) => params.get(filter) === 'true',
  )
  return { view: view.key, filters, mixed }
}

describe('viewOf', () => {
  it('is every entry when no filter is on', () => {
    expect(from('')).toEqual({ view: 'all', filters: [], mixed: false })
  })

  it('finds the view that holds all of the filters', () => {
    expect(from('?submitted=true&removalRequested=true')).toEqual({
      view: 'open',
      filters: ['submitted', 'removalRequested'],
      mixed: false,
    })
  })

  it('keeps an old link to one status inside its view', () => {
    expect(from('?removalRequested=true')).toEqual({
      view: 'open',
      filters: ['removalRequested'],
      mixed: false,
    })
  })

  it('says when a link mixes two views, and takes the first', () => {
    expect(from('?registered=true&submitted=true')).toEqual({
      view: 'open',
      filters: ['submitted'],
      mixed: true,
    })
  })
})

describe('withFilters', () => {
  it('turns on exactly these, from the first page, and keeps the rest', () => {
    expect(
      withFilters('?registered=true&page=3&q=usdc&oldestFirst=true', VIEWS, [
        'submitted',
        'removalRequested',
      ]),
    ).toBe('?q=usdc&oldestFirst=true&submitted=true&removalRequested=true')
  })

  it('leaves a clean address for every entry', () => {
    expect(withFilters('?registered=true&page=3', VIEWS, [])).toBe('')
  })
})
