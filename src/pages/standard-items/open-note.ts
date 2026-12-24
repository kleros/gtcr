import { BigNumber } from 'ethers'

/*
 * One line over a list's open requests: what a challenge takes and what it
 * pays. The bounty is a request's own deposit, as the indexer has it, so it
 * is named only while every request shown carries the same one.
 */

const one = <T>(
  values: (T | undefined)[],
  same: (a: T, b: T) => boolean,
): T | undefined => {
  const [first] = values
  return first !== undefined &&
    values.every((value) => value !== undefined && same(first, value))
    ? first
    : undefined
}

export const openNote = ({
  deposits,
  challenge,
  jurors,
  format,
}: {
  /** What each request shown put down, in wei. */
  deposits: (string | undefined)[]
  /** What a challenge to each kind of request shown takes. */
  challenge: (BigNumber | undefined)[]
  /** Kleros jurors rule here; any other arbitrator is not called that. */
  jurors: boolean
  format: (amount: BigNumber) => string | undefined
}): string | undefined => {
  if (deposits.length === 0) return undefined
  const takes = one(challenge, (a, b) => a.eq(b))
  const bounty = one(deposits, (a, b) => a === b)
  const deposit = takes ? `a deposit of ${format(takes)}` : 'a deposit'
  const back =
    bounty === undefined
      ? 'it comes back with the requester’s deposit as a bounty'
      : BigNumber.from(bounty).isZero()
        ? 'it comes back'
        : `it comes back with a bounty of ${format(BigNumber.from(bounty))}`
  return `A challenge takes ${deposit}. If the ${
    jurors ? 'jurors side' : 'arbitrator sides'
  } with you, ${back}.`
}
