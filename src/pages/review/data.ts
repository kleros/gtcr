import { gql } from 'graphql-request'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { subgraphUrl } from 'config/tcr-addresses'
import { request } from 'utils/indexer-request'
import { describeEntry, oneLine, type EntryLine } from 'utils/entry-name'
import { readRegistryMetadata } from 'utils/registry-metadata'
import type { EntryField } from 'components/curate/item-standard-fields'
import { readChallengePeriods } from 'pages/dashboard/challenge-windows'
import { MAINNET_CHAIN_IDS } from 'pages/dashboard/view'

/*
 * Every request nobody has challenged, with all of its entry's fields: what
 * the review page works through, and what the dashboard's queue reads when a
 * list is picked whose requests close later than the ones it loaded. One
 * query for every chain (about 60 KB compressed for 360 requests). Which of
 * them can still be challenged is told by their lists' challenge periods,
 * which only the chain knows (dashboard/challenge-windows.ts).
 */

/** Requests read at most: the dashboard counts to the same limit. */
export const OPEN_ENTRIES_LIMIT = 1000

/** How long a read of them stands before another may replace it. */
export const OPEN_ENTRIES_FRESH_MS = 2 * 60_000

export const OPEN_ENTRIES_QUERY = gql`
  query OpenEntries($chainIds: [Int!]!, $limit: Int!) {
    LRequest(
      where: {
        chainId: { _in: $chainIds }
        resolved: { _eq: false }
        disputed: { _eq: false }
      }
      order_by: [{ submissionTime: desc }, { id: asc }]
      limit: $limit
    ) {
      id
      chainId
      registry_id
      requestType
      requester
      deposit
      submissionTime
      arbitrator
      arbitratorExtraData
      registry {
        title
        registrationMetaEvidence {
          uri
        }
      }
      evidenceGroup {
        evidences(order_by: { number: asc }, limit: 1) {
          party
          title
          description
          fileURI
        }
      }
      item {
        itemID
        props(order_by: { label: asc }) {
          label
          description
          value
          itemType
          isIdentifier
        }
      }
    }
  }
`

export interface RawOpenEntry {
  id: string
  chainId: number
  registry_id: string
  requestType: string
  requester?: string | null
  deposit?: string | null
  submissionTime: string | number
  arbitrator?: string | null
  arbitratorExtraData?: string | null
  registry?: {
    title?: string | null
    registrationMetaEvidence?: { uri?: string | null } | null
  } | null
  evidenceGroup?: {
    evidences?:
      | {
          party?: string | null
          title?: string | null
          description?: string | null
          fileURI?: string | null
        }[]
      | null
  } | null
  item?: {
    itemID: string
    props?:
      | {
          label?: string | null
          description?: string | null
          value?: string | null
          itemType?: string | null
          isIdentifier?: boolean | null
        }[]
      | null
  } | null
}

export interface OpenEntry {
  /** The id its dashboard card has ("standard-<request id>"). */
  id: string
  chainId: number
  /** List address, lowercase. */
  registry: string
  itemID: string
  removal: boolean
  /** Lowercase. */
  requester?: string
  /** What a winning challenger takes, in wei. */
  deposit: string
  /** Unix seconds. */
  submittedAt: number
  /** The court settings the request was made with: they price a challenge. */
  arbitrator?: string
  arbitratorExtraData?: string
  /** What the requester filed with it: the reason a removal is asked for. */
  statement?: { title?: string; text?: string; file?: string }
  fields: EntryField[]
  /** What names it, the address it is about and its logo. */
  line?: EntryLine
  href: string
}

const words = (value?: string | null) => value?.trim() || undefined

/** What the requester themselves filed, never what somebody else added. */
const statementOf = (raw: RawOpenEntry): OpenEntry['statement'] => {
  const first = raw.evidenceGroup?.evidences?.[0]
  if (
    !first?.party ||
    first.party.toLowerCase() !== raw.requester?.toLowerCase()
  )
    return undefined
  const statement = {
    title: words(first.title),
    text: words(first.description),
    file: words(first.fileURI),
  }
  return Object.values(statement).some(Boolean) ? statement : undefined
}

export const toOpenEntry = (raw: RawOpenEntry): OpenEntry | undefined => {
  const itemID = raw.item?.itemID ?? raw.id.split('@')[0]
  const registry = raw.registry_id?.toLowerCase()
  if (!itemID || !registry) return undefined
  const props = raw.item?.props ?? []
  return {
    id: `standard-${raw.id}`,
    chainId: Number(raw.chainId),
    registry,
    itemID,
    removal: raw.requestType === 'ClearingRequested',
    requester: raw.requester?.toLowerCase() || undefined,
    deposit: String(raw.deposit ?? '0'),
    submittedAt: Number(raw.submissionTime) || 0,
    arbitrator: raw.arbitrator?.toLowerCase() || undefined,
    arbitratorExtraData: raw.arbitratorExtraData ?? undefined,
    statement: statementOf(raw),
    fields: props.map((prop) => ({
      label: prop.label ?? undefined,
      description: prop.description ?? undefined,
      type: prop.itemType ?? undefined,
      value: prop.value ?? '',
      isIdentifier: !!prop.isIdentifier,
    })) as EntryField[],
    line: describeEntry(
      props.map((prop) => ({
        label: oneLine(prop.label),
        value: oneLine(prop.value),
        type: prop.itemType ?? '',
        identifier: !!prop.isIdentifier,
      })),
    ),
    href: `/tcr/${raw.chainId}/${registry}/${itemID}`,
  }
}

/** A list holding open requests. */
export interface OpenList {
  /** "<chain>:<address>", as the dashboard's chips key it. */
  key: string
  chainId: number
  registry: string
  title?: string
  /** Its MetaEvidence file, which holds its logo. */
  metaURI?: string
}

export interface OpenEntries {
  entries: OpenEntry[]
  lists: OpenList[]
  /** The read stopped at its limit: there are more. */
  capped: boolean
}

export const listKey = (chainId: number, registry: string) =>
  `${chainId}:${registry}`

const listsOf = (rows: RawOpenEntry[]): OpenList[] => {
  const lists = new Map<string, OpenList>()
  for (const row of rows) {
    const registry = row.registry_id?.toLowerCase()
    if (!registry) continue
    const chainId = Number(row.chainId)
    const key = listKey(chainId, registry)
    if (!lists.has(key))
      lists.set(key, {
        key,
        chainId,
        registry,
        title: oneLine(row.registry?.title) || undefined,
        metaURI: row.registry?.registrationMetaEvidence?.uri ?? undefined,
      })
  }
  return [...lists.values()]
}

export const fetchOpenEntries = async (
  chainIds: number[],
): Promise<OpenEntries> => {
  // One indexer answers for every chain; asked once per address of it.
  const byUrl = new Map<string, number[]>()
  for (const chainId of chainIds) {
    const url = subgraphUrl[chainId]
    if (url) byUrl.set(url, [...(byUrl.get(url) ?? []), chainId])
  }
  const answers = await Promise.all(
    [...byUrl].map(([url, ids]) =>
      request<{ LRequest?: RawOpenEntry[] }>(url, OPEN_ENTRIES_QUERY, {
        chainIds: ids,
        limit: OPEN_ENTRIES_LIMIT,
      }),
    ),
  )
  return {
    entries: answers.flatMap((answer) =>
      (answer.LRequest ?? [])
        .map(toOpenEntry)
        .filter((entry): entry is OpenEntry => !!entry),
    ),
    lists: listsOf(answers.flatMap((answer) => answer.LRequest ?? [])),
    capped: answers.some(
      (answer) => (answer.LRequest ?? []).length >= OPEN_ENTRIES_LIMIT,
    ),
  }
}

/** Shared by the dashboard and the review page, so one read serves both. */
export const useOpenEntries = (
  chainIds: number[],
  enabled = true,
  /** Read again this often while on screen; not at all by default. */
  refreshMs?: number,
) =>
  useQuery({
    queryKey: ['openEntries', [...chainIds].sort((a, b) => a - b).join(',')],
    queryFn: () => fetchOpenEntries(chainIds),
    enabled,
    staleTime: OPEN_ENTRIES_FRESH_MS,
    refetchInterval: refreshMs ?? false,
    refetchOnWindowFocus: true,
  })

/** Requests before a submitter stops being new to the lists. */
export const NEWCOMER_REQUESTS = 20
/** Submitters asked about at once: a full queue has about ten. */
const NEWCOMER_ASKED = 40

/** The query for them: one aliased read each, no longer than it has to be. */
export const newcomersQuery = (requesters: string[]) => `
  query Newcomers($chainIds: [Int!]!) {
    ${requesters
      .map(
        (requester, index) => `r${index}: LRequest(
      limit: ${NEWCOMER_REQUESTS}
      where: { requester: { _eq: "${requester}" }, chainId: { _in: $chainIds } }
    ) {
      id
    }`,
      )
      .join('\n    ')}
  }
`

/**
 * The open requests' submitters who have sent few so far. Over a year on
 * Gnosis (to 24 Dec 2026) a request from one of them lost in court about
 * four times as often as any other (4.2% against 1.1%), so the queue says
 * so. Nothing waits for this read, and nothing is said when it fails.
 */
export const useNewSubmitters = (entries?: OpenEntry[]) => {
  const requesters = [
    ...new Set(
      (entries ?? [])
        .map(({ requester }) => requester)
        .filter((requester): requester is string =>
          /^0x[0-9a-f]{40}$/.test(requester ?? ''),
        ),
    ),
  ]
    // One order whatever the queue's, so a refresh asks nothing again.
    .sort((a, b) => (a < b ? -1 : 1))
    .slice(0, NEWCOMER_ASKED)
  const chainIds = MAINNET_CHAIN_IDS
  const url = subgraphUrl[chainIds[0]]
  return useQuery({
    queryKey: ['newSubmitters', requesters.join(',')],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const answer = await request<Record<string, unknown[]>>(
        url!,
        newcomersQuery(requesters),
        { chainIds },
      )
      return new Set(
        requesters.filter(
          (_, index) =>
            (answer[`r${index}`]?.length ?? NEWCOMER_REQUESTS) <
            NEWCOMER_REQUESTS,
        ),
      )
    },
    enabled: !!url && requesters.length > 0,
    staleTime: 10 * 60_000,
    retry: 1,
  }).data
}

/** Challenge periods in seconds, by listKey; a list not read yet is missing. */
export type Periods = Map<string, number>

/** In one order whichever list has the newest request, so a refresh asks nothing again. */
const listsKey = (lists?: OpenList[]) =>
  lists
    ?.map(({ key }) => key)
    .sort()
    .join(',')

/** Every list's challenge period, one call per chain. */
export const useListPeriods = (lists?: OpenList[]) =>
  useQuery({
    queryKey: ['openListPeriods', listsKey(lists)],
    // A request on one more list must not blank the queue being read.
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<Periods> => {
      const byChain = new Map<number, string[]>()
      for (const { chainId, registry } of lists ?? [])
        byChain.set(chainId, [...(byChain.get(chainId) ?? []), registry])
      const read = await Promise.all(
        [...byChain].map(async ([chainId, addresses]) => {
          const periods = await readChallengePeriods(chainId, addresses)
          return [...periods].map(
            ([registry, period]) =>
              [listKey(chainId, registry), period] as const,
          )
        }),
      )
      return new Map(read.flat())
    },
    enabled: !!lists && lists.length > 0,
    staleTime: 5 * 60_000,
    // A node that did not answer is asked again by itself: without a list's
    // period none of its requests can say when it closes.
    refetchInterval: (query) =>
      query.state.data && query.state.data.size < (lists?.length ?? 0)
        ? 20_000
        : false,
  })

/** The lists' logos, by listKey: most of them ship with the app. */
export const useListLogos = (lists?: OpenList[]) =>
  useQuery({
    queryKey: ['openListLogos', listsKey(lists)],
    placeholderData: keepPreviousData,
    queryFn: async () =>
      Object.fromEntries(
        await Promise.all(
          (lists ?? []).map(async (list) => {
            const file = await readRegistryMetadata(list.metaURI, {
              urgent: true,
            }).catch(() => null)
            return [list.key, file?.logoURI] as const
          }),
        ),
      ),
    enabled: !!lists && lists.length > 0,
    staleTime: Infinity,
  }).data
