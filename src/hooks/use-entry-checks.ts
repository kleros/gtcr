import { useQuery } from '@tanstack/react-query'
import { gql } from 'graphql-request'
import { subgraphUrl } from 'config/tcr-addresses'
import { NETWORKS } from 'config/networks'
import { MAINNET_CHAIN_IDS } from 'pages/dashboard/view'
import { request } from 'utils/indexer-request'
import { readContractFacts } from 'utils/contract-facts'
import {
  submitterRecord,
  type CheckSubject,
  type DisputedRow,
} from 'utils/entry-checks'
import {
  standardHit,
  standardSearchWhere,
  type RawStandardHit,
  type SearchHit,
} from 'components/layout/site-search-data'

/*
 * The reads behind an entry's checks (components/curate/entry-checks.tsx).
 * The two indexer queries are asked together, so they travel as one request
 * (utils/indexer-request.ts); each answer is kept for the visit, since a
 * reviewer meets the same few submitters again and again.
 */

const KEEP_MS = 10 * 60_000
export const RELATED_LIMIT = 40
const REQUESTS_LIMIT = 1000

export const RELATED_ENTRIES_QUERY = gql`
  query RelatedEntries($where: LItem_bool_exp!, $limit: Int!) {
    LItem(
      limit: $limit
      where: $where
      order_by: { latestRequestSubmissionTime: desc }
    ) {
      itemID
      status
      disputed
      chainId
      registry_id
      registry {
        title
      }
      props(order_by: { label: asc }) {
        label
        value
        isIdentifier
        itemType
      }
    }
  }
`

export const SUBMITTER_RECORD_QUERY = gql`
  query SubmitterRecord($requester: String!, $chainIds: [Int!]!, $limit: Int!) {
    requests: LRequest(
      limit: $limit
      where: { requester: { _eq: $requester }, chainId: { _in: $chainIds } }
    ) {
      resolved
    }
    disputed: LRequest(
      limit: $limit
      where: {
        requester: { _eq: $requester }
        chainId: { _in: $chainIds }
        disputed: { _eq: true }
      }
    ) {
      resolved
      disputeOutcome
    }
  }
`

/** A testnet entry is compared with the testnet, any other with every mainnet. */
const scopeOf = (chainId: number) =>
  chainId === NETWORKS.sepolia ? [NETWORKS.sepolia] : MAINNET_CHAIN_IDS

export interface RelatedEntry extends SearchHit {
  list: string
}

/** What the entry's address answers on its own chain. */
export const useContractFacts = (subject?: CheckSubject) =>
  useQuery({
    queryKey: [
      'contractFacts',
      subject?.chainId,
      subject?.address.toLowerCase(),
    ],
    queryFn: () => readContractFacts(subject!.chainId!, subject!.address),
    enabled: !!subject?.readable,
    staleTime: KEEP_MS,
    retry: false,
  })

/**
 * Every other entry on Standard lists that names the same address. The same
 * submission on another list has the same item ID, so an entry is itself
 * only on its own list and chain.
 */
export const useRelatedEntries = (
  address: string | undefined,
  chainId: number,
  self: { registry?: string; itemID?: string } = {},
  limit = RELATED_LIMIT,
) =>
  useQuery({
    queryKey: [
      'relatedEntries',
      scopeOf(chainId),
      address?.toLowerCase(),
      limit,
    ],
    queryFn: async () => {
      const data = await request<{
        LItem: (RawStandardHit & { registry?: { title?: string } })[]
      }>(subgraphUrl[chainId]!, RELATED_ENTRIES_QUERY, {
        where: standardSearchWhere(address!, scopeOf(chainId)),
        limit,
      })
      return data.LItem.map(
        (raw): RelatedEntry => ({
          ...standardHit(raw),
          list: raw.registry?.title?.trim() ?? '',
        }),
      )
    },
    select: (hits) =>
      hits.filter(
        (hit) =>
          hit.chainId !== chainId ||
          hit.itemID !== self.itemID ||
          hit.registry !== self.registry?.toLowerCase(),
      ),
    enabled: !!address && !!subgraphUrl[chainId],
    staleTime: KEEP_MS,
    retry: 1,
  })

/** How the requester's earlier requests went, on Standard lists. */
export const useSubmitterRecord = (
  requester: string | undefined,
  chainId: number,
) =>
  useQuery({
    queryKey: ['submitterRecord', scopeOf(chainId), requester?.toLowerCase()],
    queryFn: async () => {
      const data = await request<{
        requests: unknown[]
        disputed: DisputedRow[]
      }>(subgraphUrl[chainId]!, SUBMITTER_RECORD_QUERY, {
        requester: requester!.toLowerCase(),
        chainIds: scopeOf(chainId),
        limit: REQUESTS_LIMIT,
      })
      return submitterRecord(data.requests, data.disputed, REQUESTS_LIMIT)
    },
    enabled: !!requester && !!subgraphUrl[chainId],
    staleTime: KEEP_MS,
    retry: 1,
  })
