import { describe, expect, it } from 'vitest'
import { searchStrToFilterObjStandard } from 'utils/filters'
import {
  firstStandardItemsVariables,
  pageFrom,
  standardItemsVariables,
  standardItemsWhere,
} from './query'

const REGISTRY = '0xee1502e29795ef6c2d60f8d7120596abe3bad990'

const whereOf = (search: string, networks?: string[]) =>
  standardItemsWhere({
    registry: REGISTRY,
    filters: searchStrToFilterObjStandard(search),
    networks,
  })

describe('pageFrom', () => {
  it('reads a whole number from 1, and anything else as the first page', () => {
    expect(pageFrom('3')).toBe(3)
    for (const page of ['0', '-2', '1.5', 'abc', '', undefined])
      expect(pageFrom(page)).toBe(1)
  })
})

describe('standardItemsWhere', () => {
  it('asks for the list’s every entry when nothing is filtered', () => {
    expect(whereOf('')).toEqual({ registry_id: { _eq: REGISTRY } })
  })

  it('puts one status beside the list, several under one "or"', () => {
    expect(whereOf('?registered=true')).toEqual({
      registry_id: { _eq: REGISTRY },
      status: { _eq: 'Registered' },
    })
    expect(whereOf('?submitted=true&removalRequested=true')).toEqual({
      registry_id: { _eq: REGISTRY },
      _or: [
        { status: { _eq: 'RegistrationRequested' }, disputed: { _eq: false } },
        { status: { _eq: 'ClearingRequested' }, disputed: { _eq: false } },
      ],
    })
  })

  it('finds what was ever in court by its requests, whatever it is now', () => {
    expect(whereOf('?disputedBefore=true')).toEqual({
      registry_id: { _eq: REGISTRY },
      requests: { disputed: { _eq: true } },
    })
  })

  it('keeps both "or"s when several statuses meet several networks', () => {
    const where = whereOf('?submitted=true&removalRequested=true', [
      'eip155:1',
      'eip155:8453',
    ])
    expect(where).not.toHaveProperty('_or')
    expect(where._and).toHaveLength(2)
  })
})

describe('standardItemsVariables', () => {
  const ask = (search: string, term?: string) =>
    standardItemsVariables({
      registry: REGISTRY,
      filters: searchStrToFilterObjStandard(search),
      where: whereOf(search),
      term,
    })

  it('asks for one page, newest first', () => {
    expect(ask('?page=3')).toMatchObject({
      offset: 80,
      limit: 40,
      order_by: [{ latestRequestSubmissionTime: 'desc' }],
      registryId: REGISTRY,
    })
    expect(ask('?oldestFirst=true').order_by).toEqual([
      { latestRequestSubmissionTime: 'asc' },
    ])
  })

  it('asks the whole list for a term, its wildcards taken literally', () => {
    expect(ask('?page=3', '50%_off')).toMatchObject({
      offset: 0,
      limit: 100,
      where: { keywords: { _ilike: '%50\\%\\_off%' } },
    })
  })
})

describe('firstStandardItemsVariables', () => {
  // The router asks early with this; the page then has to find that answer
  // under the same key, or every visit reads its first page twice.
  it('is what the page itself builds from the same address', () => {
    const search = '?registered=true&page=2&oldestFirst=true'
    expect(firstStandardItemsVariables(search, REGISTRY)).toEqual(
      standardItemsVariables({
        registry: REGISTRY,
        filters: searchStrToFilterObjStandard(search),
        where: whereOf(search),
      }),
    )
  })
})
