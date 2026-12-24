import { BigNumber } from 'ethers'
import type { V2Field } from 'components/curate/v2'
import { DISPUTE_STATUS } from 'utils/item-status'

/*
 * An entry as the indexer returns it, read for the list. Numbers arrive as
 * text, and an entry a list's relayer added directly has no request at all:
 * whatever is missing reads as zero rather than taking the page down.
 */

/** A dispute round exactly as the indexer returns it (numbers as strings). */
export interface IndexedRound {
  appealPeriodStart: string
  appealPeriodEnd: string
  ruling: string
  hasPaidRequester: boolean
  hasPaidChallenger: boolean
  amountPaidRequester: string
  amountPaidChallenger: string
}

/** A request exactly as the indexer returns it. */
export interface IndexedRequest {
  disputed: boolean
  disputeID: string
  submissionTime: string
  resolutionTime?: string | null
  resolved: boolean
  deposit: string
  rounds: IndexedRound[]
}

/** A Standard entry exactly as the indexer returns it, before decoding. */
export interface IndexedItem {
  status: string
  data: string
  requests?: IndexedRequest[]
  props?: V2Field[]
  itemID?: string
  decodedData?: unknown[]
  mergedData?: V2Field[]
  [key: string]: unknown
}

const amount = (value: string | null | undefined): BigNumber => {
  try {
    return BigNumber.from(value || 0)
  } catch {
    return BigNumber.from(0)
  }
}

export const readIndexedItem = (item: IndexedItem, now: number) => {
  // An empty list has no first request, whatever its type says.
  const request = item.requests?.[0] as IndexedRequest | undefined
  const round = request?.rounds?.[0] as IndexedRound | undefined
  const disputed = !!request?.disputed
  const resolved = !request || request.resolved

  return {
    ...item,
    ID: item.itemID,
    itemID: item.itemID,
    disputeStatus: !disputed
      ? DISPUTE_STATUS.WAITING
      : resolved
        ? DISPUTE_STATUS.SOLVED
        : Number(round?.appealPeriodEnd) > now
          ? DISPUTE_STATUS.APPEALABLE
          : DISPUTE_STATUS.WAITING,
    disputed,
    resolved,
    disputeID: request?.disputeID,
    deposit: request?.deposit,
    submissionTime: amount(request?.submissionTime),
    hasPaid: [false, !!round?.hasPaidRequester, !!round?.hasPaidChallenger],
    currentRuling:
      round?.ruling === 'Accept' ? 1 : round?.ruling === 'Reject' ? 2 : 0,
    appealStart: amount(round?.appealPeriodStart),
    appealEnd: amount(round?.appealPeriodEnd),
    amountPaid: [
      BigNumber.from(0),
      amount(round?.amountPaidRequester),
      amount(round?.amountPaidChallenger),
    ],
  }
}

/**
 * When a settled entry got the status it has: its last request's end, in
 * Unix seconds. Nothing while a request is open, or where there never was
 * one.
 */
export const settledAt = (item: {
  requests?: { resolved?: boolean; resolutionTime?: unknown }[]
}): number | undefined => {
  const request = item.requests?.[0]
  const at = Number(request?.resolutionTime)
  return request?.resolved && Number.isFinite(at) && at > 0 ? at : undefined
}
