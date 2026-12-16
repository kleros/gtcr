import { BigNumber, type BigNumberish } from 'ethers'
import { PARTY, SUBGRAPH_RULING } from 'utils/status-constants'

/*
 * Where each side of an appeal stands, from the round being funded, for the
 * case panel's funding band (appeal-funding-band.tsx). Standard and Stake
 * entries read the same round fields and the same contract rules, so the
 * two pages share this:
 *
 * - a side can be funded while now < appealPeriodEnd, and the side the
 *   jurors ruled against only while now < floor((start + end) / 2), the
 *   contracts' integer division (LightGeneralizedTCR, GeneralizedTCR and
 *   PermanentGTCR alike); with no decisive ruling both sides fund until the
 *   end;
 * - the contract refuses more for a side once it is fully funded
 *   (hasPaid), and a new round starts as soon as both are.
 *
 * The party is the one fundAppeal takes: a button for a side opens the
 * funding dialog on exactly that party (PARTY.REQUESTER is 1, CHALLENGER 2
 * in every Curate contract).
 */

/** The fields of the round being funded that this reads. */
export interface FundingRound {
  ruling?: string | null
  hasPaidRequester?: boolean | null
  hasPaidChallenger?: boolean | null
  amountPaidRequester?: BigNumberish | null
  amountPaidChallenger?: BigNumberish | null
  appealPeriodStart?: BigNumberish | null
  appealPeriodEnd?: BigNumberish | null
}

/** What a side's appeal fee is, and what its backers can win. */
export interface SideFees {
  /** The side's whole appeal fee: the court's cost plus its stake. */
  required: BigNumber
  /** What backers win, at most, if they fund what is still needed. */
  reward: BigNumber
}

export interface FundingSide {
  /** PARTY.REQUESTER or PARTY.CHALLENGER: the side a contribution funds. */
  party: number
  /** "submitter", "requester" or "challenger". */
  name: string
  /** For or against the current ruling; none when jurors refused to rule. */
  role?: 'winning' | 'losing'
  /** The contract counts the side fully funded. */
  funded: boolean
  /** The share of the side's appeal fee raised, 0 to 1. */
  share: number
  paid: BigNumber
  required: BigNumber
  reward: BigNumber
  /** Unix seconds: the side can be funded until then. */
  deadline: number
  /**
   * It can still be funded: not fully funded, and its deadline not passed
   * by the chain's clock, which the contracts and the page's statuses go by.
   */
  open: boolean
}

const seconds = (value: BigNumberish | null | undefined): number => {
  const n = Number(value?.toString() ?? 0)
  return Number.isFinite(n) ? n : 0
}

const amount = (value: BigNumberish | null | undefined): BigNumber => {
  try {
    return BigNumber.from(value?.toString() ?? 0)
  } catch {
    return BigNumber.from(0)
  }
}

/** Basis points, as the contracts' multipliers count them. */
const SHARE_UNITS = 10_000

const shareOf = (paid: BigNumber, required: BigNumber): number => {
  if (required.lte(0)) return 0
  if (paid.gte(required)) return 1
  if (paid.lte(0)) return 0
  return paid.mul(SHARE_UNITS).div(required).toNumber() / SHARE_UNITS
}

/** The requester's side, then the challenger's: the jury tally's order. */
export const fundingSides = ({
  round,
  requesterName,
  requester,
  challenger,
  chainTime,
}: {
  round: FundingRound
  /** "submitter" for a submission, "requester" for a removal. */
  requesterName: string
  requester: SideFees
  challenger: SideFees
  /**
   * Unix seconds by the chain's clock (WalletContext's timestamp, from which
   * the page's statuses are read too), not the device's: a device clock
   * minutes off would offer a side the contract already refuses, or hide
   * one it still takes.
   */
  chainTime: number
}): [FundingSide, FundingSide] => {
  const start = seconds(round.appealPeriodStart)
  const end = seconds(round.appealPeriodEnd)
  const half = start + Math.floor((end - start) / 2)
  const decisive =
    round.ruling === SUBGRAPH_RULING.ACCEPT ||
    round.ruling === SUBGRAPH_RULING.REJECT
  const winner =
    round.ruling === SUBGRAPH_RULING.ACCEPT ? PARTY.REQUESTER : PARTY.CHALLENGER

  const side = (party: number): FundingSide => {
    const isRequester = party === PARTY.REQUESTER
    const fees = isRequester ? requester : challenger
    const paid = amount(
      isRequester ? round.amountPaidRequester : round.amountPaidChallenger,
    )
    const funded = !!(isRequester
      ? round.hasPaidRequester
      : round.hasPaidChallenger)
    const deadline = decisive && party !== winner ? half : end
    return {
      party,
      name: isRequester ? requesterName : 'challenger',
      role: decisive ? (party === winner ? 'winning' : 'losing') : undefined,
      funded,
      share: funded ? 1 : shareOf(paid, fees.required),
      paid,
      required: fees.required,
      reward: fees.reward,
      deadline,
      open: !funded && chainTime < deadline,
    }
  }

  return [side(PARTY.REQUESTER), side(PARTY.CHALLENGER)]
}

/**
 * The share as the band prints it: 100 only once the contract counts the
 * side funded, so 99.6% raised never reads as done, and "<1" for a sliver
 * the bar still draws as a dot.
 */
export const sharePercent = (side: Pick<FundingSide, 'funded' | 'share'>) =>
  side.funded
    ? '100'
    : side.share > 0 && side.share < 0.01
      ? '<1'
      : String(Math.min(99, Math.floor(side.share * 100)))
