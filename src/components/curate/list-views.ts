import type React from 'react'
import type { StatusTone } from './primitives'
import { FILTER_KEYS } from 'utils/filters'

/*
 * A list's views: its entries by what can be done about them. Each view sets
 * one or more of the status filters in the URL (utils/filters.ts), so a link
 * to a single status still opens, inside the view it belongs to.
 */

export interface ListView {
  key: string
  label: string
  /** The status filters it turns on; none for every entry. */
  filters: string[]
  tone?: StatusTone
  /** A mark before the label, where a dot is not what it needs. */
  icon?: React.ReactNode
  /** How many entries it holds; none while unknown. */
  count?: number
  /** The count is a lower bound: "1,000+". */
  capped?: boolean
  /** What it holds, in a sentence. */
  hint?: string
}

/** The view the URL's filters are in, and which of its filters are on. */
export const viewOf = <V extends ListView>(
  views: V[],
  on: (filter: string) => boolean,
): {
  view: V
  /** The filters that are on, of the ones this view has. */
  filters: string[]
  /** Filters of another view are on as well: a link no tab writes. */
  mixed: boolean
} => {
  const active = views.flatMap((view) => view.filters).filter(on)
  const view =
    views.find((candidate) => candidate.filters.includes(active[0])) ?? views[0]
  const filters = view.filters.filter(on)
  return { view, filters, mixed: filters.length < active.length }
}

/** The page's query string with exactly these status filters on, page 1. */
export const withFilters = (
  search: string,
  views: ListView[],
  filters: string[],
): string => {
  const params = new URLSearchParams(search)
  for (const view of views)
    for (const filter of view.filters) params.delete(filter)
  for (const filter of filters) params.set(filter, 'true')
  params.delete(FILTER_KEYS.PAGE)
  return params.size > 0 ? `?${params.toString()}` : ''
}
