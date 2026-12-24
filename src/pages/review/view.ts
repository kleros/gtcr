import { displayableValue } from 'utils/display-value'
import { listKey, type OpenEntry, type OpenList, type Periods } from './data'

/*
 * The review queue as plain data: which requests can still be challenged,
 * in what order, and which of them a search or a list keeps.
 */

export type ReviewSort = 'closing' | 'newest'

export interface ReviewRow {
  entry: OpenEntry
  /** "<chain>/<list>/<item>": the entry's own address, and the URL's. */
  key: string
  /** When its challenge period ends; undefined while that is not known. */
  end?: number
}

export const entryKey = ({
  chainId,
  registry,
  itemID,
}: Pick<OpenEntry, 'chainId' | 'registry' | 'itemID'>) =>
  `${chainId}/${registry}/${itemID}`

/** An entry's address read back from the URL; undefined when it is not one. */
export const parseEntryKey = (key?: string | null) => {
  const [, chainId, registry, itemID] =
    /^(\d+)\/(0x[0-9a-f]{40})\/(0x[0-9a-f]{64})$/i.exec(key ?? '') ?? []
  return itemID
    ? {
        chainId: Number(chainId),
        registry: registry.toLowerCase(),
        itemID,
      }
    : undefined
}

/**
 * The requests a challenge can still reach. The contracts take one until the
 * period's last second has passed; a list whose period is not known yet
 * keeps its requests, without a time.
 */
export const reviewRows = (
  entries: OpenEntry[],
  periods: Periods | undefined,
  now: number,
): ReviewRow[] => {
  const rows: ReviewRow[] = []
  for (const entry of entries) {
    const period = periods?.get(listKey(entry.chainId, entry.registry))
    const end = period === undefined ? undefined : entry.submittedAt + period
    if (end !== undefined && end < now) continue
    rows.push({ entry, key: entryKey(entry), end })
  }
  return rows
}

/** Closing soonest first, those without a known time last; or newest first. */
export const sortRows = (rows: ReviewRow[], sort: ReviewSort): ReviewRow[] =>
  [...rows].sort((a, b) =>
    sort === 'newest'
      ? b.entry.submittedAt - a.entry.submittedAt
      : (a.end ?? Infinity) - (b.end ?? Infinity) ||
        a.entry.submittedAt - b.entry.submittedAt,
  )

/** Any value the entry holds, its ID or its submitter, anywhere in it. */
export const matchesSearch = (entry: OpenEntry, search: string): boolean => {
  const query = search.trim().toLowerCase()
  if (!query) return true
  return [
    entry.itemID,
    entry.requester,
    entry.line?.address?.network,
    ...entry.fields.map((field) => displayableValue(field.value)),
  ].some((value) =>
    String(value ?? '')
      .toLowerCase()
      .includes(query),
  )
}

export interface ListCount extends OpenList {
  count: number
}

/** The lists the rows sit on, the one with most first. */
export const countLists = (
  rows: ReviewRow[],
  lists: OpenList[],
): ListCount[] => {
  const counts = new Map<string, number>()
  for (const { entry } of rows) {
    const key = listKey(entry.chainId, entry.registry)
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return lists
    .map((list) => ({ ...list, count: counts.get(list.key) ?? 0 }))
    .filter((list) => list.count > 0)
    .sort((a, b) => b.count - a.count)
}

/** What the rows' bounties add up to, in each chain's own coin. */
export const bountiesByChain = (rows: ReviewRow[]): [number, bigint][] => {
  const sums = new Map<number, bigint>()
  for (const { entry } of rows) {
    let deposit = 0n
    try {
      deposit = BigInt(entry.deposit)
    } catch {
      // A malformed amount adds nothing.
    }
    if (deposit > 0n)
      sums.set(entry.chainId, (sums.get(entry.chainId) ?? 0n) + deposit)
  }
  return [...sums]
}

/**
 * The row to open once `key` is marked as checked: the next one not checked
 * yet, then from the top; undefined when every row is.
 */
export const nextUnchecked = (
  rows: ReviewRow[],
  key: string,
  checked: (row: ReviewRow) => boolean,
): ReviewRow | undefined => {
  const at = rows.findIndex((row) => row.key === key)
  return [...rows.slice(at + 1), ...rows.slice(0, Math.max(at, 0))].find(
    (row) => row.key !== key && !checked(row),
  )
}
