import { displayableValue } from './display-value'
import { READ_ENDPOINTS, type ContractFacts } from './contract-facts'
import { parseRichAddress, references, shortNetworkName } from './rich-address'

/*
 * What an entry says that a machine can check. It works from the columns'
 * types and names, never from the list: any list with an address column gets
 * the contract check, and any list that also asks for a symbol or decimals
 * gets the token one.
 */

export interface CheckedField {
  label?: string
  type?: string
  value?: unknown
}

/** The address an entry is about, on the chain it names. */
export interface CheckSubject {
  address: string
  /** "Ethereum" */
  network: string
  /** Absent on a network that is not an EVM chain. */
  chainId?: number
  /** The network has an endpoint to ask (contract-facts.ts). */
  readable: boolean
}

const EVM_ADDRESS = /^0x[0-9a-fA-F]{40}$/

const textOf = (field: CheckedField): string => {
  const value = displayableValue(field.value)
  return value === undefined || value === null ? '' : String(value).trim()
}

const typeOf = (field: CheckedField) =>
  typeof field.type === 'string' ? field.type.toLowerCase() : ''

const evmNetwork = (chainId: number) =>
  shortNetworkName(
    references.find(
      (reference) =>
        reference.namespaceId === 'eip155' && reference.id === String(chainId),
    )?.name ?? `chain ${chainId}`,
  )

/**
 * The first address among the entry's fields: a rich address names its own
 * network, a plain one lives on the list's chain. An address that fails its
 * network's format has nothing to check (the field itself says "Invalid").
 */
export const checkSubject = (
  fields: CheckedField[],
  listChainId: number,
): CheckSubject | undefined => {
  for (const field of fields) {
    const type = typeOf(field)
    const value = textOf(field)
    if (type === 'rich address') {
      const rich = parseRichAddress(value)
      if (!rich?.passedTest) continue
      const { reference, address } = rich
      const chainId =
        reference.namespaceId === 'eip155' ? Number(reference.id) : undefined
      return {
        address,
        network: shortNetworkName(reference.name),
        chainId,
        readable: chainId !== undefined && !!READ_ENDPOINTS[chainId],
      }
    }
    if (type === 'address' && EVM_ADDRESS.test(value))
      return {
        address: value,
        network: evmNetwork(listChainId),
        chainId: listChainId,
        readable: !!READ_ENDPOINTS[listChainId],
      }
  }
  return undefined
}

export type TokenFact = 'name' | 'symbol' | 'decimals'

const TOKEN_LABELS: Record<string, TokenFact> = {
  name: 'name',
  'token name': 'name',
  symbol: 'symbol',
  ticker: 'symbol',
  'token symbol': 'symbol',
  decimals: 'decimals',
  'token decimals': 'decimals',
}

/**
 * The columns that ask for what a token's contract answers. Only a list that
 * asks for a symbol or decimals is about tokens: a "Name" alone may name
 * anything.
 */
export const tokenColumns = <Field extends { label?: string }>(
  fields: Field[],
): Partial<Record<TokenFact, Field>> | undefined => {
  const found: Partial<Record<TokenFact, Field>> = {}
  for (const field of fields) {
    const fact = TOKEN_LABELS[(field.label ?? '').trim().toLowerCase()]
    if (fact) found[fact] ??= field
  }
  return found.symbol || found.decimals ? found : undefined
}

export const TOKEN_FACTS: TokenFact[] = ['name', 'symbol', 'decimals']

/** What an entry claims about a token, where it claims anything. */
export const tokenClaims = (
  fields: CheckedField[],
): Partial<Record<TokenFact, string>> | undefined => {
  const columns = tokenColumns(fields.filter((field) => textOf(field) !== ''))
  if (!columns) return undefined
  const claims: Partial<Record<TokenFact, string>> = {}
  for (const fact of TOKEN_FACTS) {
    const field = columns[fact]
    if (field) claims[fact] = textOf(field)
  }
  return claims
}

export interface TokenComparison {
  /** Claims the contract gives the same answer to. */
  same: TokenFact[]
  /** Claims it answers differently, with its own answer. */
  different: { fact: TokenFact; onChain: string }[]
  /** Claims it gives no answer to. */
  silent: TokenFact[]
}

/** The claims against the contract's own answers, to the letter. */
export const compareToken = (
  claims: Partial<Record<TokenFact, string>>,
  facts: ContractFacts,
): TokenComparison => {
  const result: TokenComparison = { same: [], different: [], silent: [] }
  for (const fact of TOKEN_FACTS) {
    const claim = claims[fact]
    if (claim === undefined) continue
    const answer = facts[fact]
    if (answer === undefined) result.silent.push(fact)
    else if (String(answer) === claim) result.same.push(fact)
    else result.different.push({ fact, onChain: String(answer) })
  }
  return result
}

/** One disputed request, as the submitter's record reads it. */
export interface DisputedRow {
  resolved?: boolean | null
  /** The court's ruling: Accept is for the requester. */
  disputeOutcome?: string | null
}

export interface SubmitterRecord {
  requests: number
  /** The read stopped at its limit: there are more. */
  capped: boolean
  challenged: number
  /** Rulings that went against them. */
  lost: number
}

export const submitterRecord = (
  requests: unknown[],
  disputed: DisputedRow[],
  limit: number,
): SubmitterRecord => ({
  requests: requests.length,
  capped: requests.length >= limit,
  challenged: disputed.length,
  lost: disputed.filter(
    (row) => row.resolved && row.disputeOutcome === 'Reject',
  ).length,
})
