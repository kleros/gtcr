import { likePattern } from 'utils/like-pattern'
import { searchStrToFilterObjStandard } from 'utils/filters'
import {
  networkPrefixes,
  networksFrom,
  standardNetworkWhere,
} from 'components/curate/registry-shared-network'
import { listSearchFrom } from 'components/curate/registry-shared-search'

/*
 * What a Standard list's page asks the indexer for, from its URL. The page
 * and the read its router starts early (items-router.tsx) both build it
 * here, so the early read is the one the page then finds in its cache.
 */

export const ITEMS_PER_PAGE = 40
/** Whole-list search results shown at once (the indexer's keyword match). */
export const SEARCH_LIMIT = 100
/** The shortest term the indexer's keyword search is asked for. */
export const SEARCH_MIN = 2

type Filters = Record<string, string | boolean>
type Where = Record<string, unknown>

/** The page the URL asks for: a whole number from 1. */
export const pageFrom = (page: unknown): number => {
  const number = Number(page)
  return Number.isInteger(number) && number > 0 ? number : 1
}

/** Each status filter as the indexer keeps it. */
const STATUS_WHERE: [key: string, where: Where][] = [
  ['absent', { status: { _eq: 'Absent' } }],
  ['registered', { status: { _eq: 'Registered' } }],
  [
    'submitted',
    { status: { _eq: 'RegistrationRequested' }, disputed: { _eq: false } },
  ],
  [
    'removalRequested',
    { status: { _eq: 'ClearingRequested' }, disputed: { _eq: false } },
  ],
  [
    'challengedSubmissions',
    { status: { _eq: 'RegistrationRequested' }, disputed: { _eq: true } },
  ],
  [
    'challengedRemovals',
    { status: { _eq: 'ClearingRequested' }, disputed: { _eq: true } },
  ],
]

/** The list's entries the filters keep, on the chosen networks. */
export const standardItemsWhere = ({
  registry,
  filters,
  networks = [],
}: {
  /** The list's address, lowercase. */
  registry?: string
  filters: Filters
  /** CAIP-2 keys; none for every network. */
  networks?: string[]
}): Where => {
  const statuses = STATUS_WHERE.filter(([key]) => filters[key]).map(
    ([, where]) => where,
  )
  const network = standardNetworkWhere(networkPrefixes(networks))
  const where: Where = {
    registry_id: { _eq: registry },
    // Any of the entry's requests went to court, whatever its status now.
    ...(filters.disputedBefore
      ? { requests: { disputed: { _eq: true } } }
      : {}),
  }
  if (statuses.length <= 1) return { ...where, ...statuses[0], ...network }
  // Two `_or`s cannot share one object, so they meet under `_and`.
  if (network && '_or' in network)
    return { ...where, _and: [{ _or: statuses }, network] }
  return { ...where, _or: statuses, ...network }
}

/** The variables of STANDARD_ITEMS_QUERY for one page, or for one search. */
export const standardItemsVariables = ({
  registry,
  filters,
  where,
  term,
}: {
  registry?: string
  filters: Filters
  where: Where
  /** Asks the whole list for this term, in one page, instead of a page. */
  term?: string
}) => ({
  offset: term ? 0 : (pageFrom(filters.page) - 1) * ITEMS_PER_PAGE,
  limit: term ? SEARCH_LIMIT : ITEMS_PER_PAGE,
  order_by: [
    { latestRequestSubmissionTime: filters.oldestFirst ? 'asc' : 'desc' },
  ],
  where: term ? { ...where, keywords: { _ilike: likePattern(term) } } : where,
  registryId: registry,
})

/** The page's first read, before anything about the list is known. */
export const firstStandardItemsVariables = (
  search: string,
  registry: string,
) => {
  const filters = searchStrToFilterObjStandard(search)
  const term = listSearchFrom(search).trim()
  return standardItemsVariables({
    registry,
    filters,
    where: standardItemsWhere({
      registry,
      filters,
      networks: networksFrom(search),
    }),
    term: term.length >= SEARCH_MIN ? term : undefined,
  })
}
