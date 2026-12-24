import React from 'react'
import styled from 'styled-components'
import { useContractFacts } from 'hooks/use-entry-checks'
import {
  checkSubject,
  TOKEN_FACTS,
  tokenColumns,
  type CheckSubject,
  type TokenFact,
} from 'utils/entry-checks'
import type { ContractFacts } from 'utils/contract-facts'
import { chainOfId, shortNetworkName } from 'utils/rich-address'
import {
  Flagged,
  Lines,
  Passed,
  Quiet,
  TextButton,
} from 'components/curate/entry-checks'
import type { SubmissionValues } from './form'

/*
 * What the typed address says about itself, under its field, while it can
 * still be put right. The network picker opens on Ethereum, so an address
 * pasted from another network is the easiest mistake to make here and one
 * that costs the deposit: a network that holds no contract at that address
 * says so. A token's contract also says its name, symbol and decimals, which
 * the form offers to fill in. It never does so by itself: a listing policy
 * may ask for the project's own name, which is not always the contract's.
 */

const listOf = new Intl.ListFormat('en-GB', { type: 'conjunction' })

const Note = styled.div`
  color: var(--color-muted);
  font-size: var(--fs-small);
  line-height: 22px;

  /* The words' line is 22px here, so the marks sit 4px down as elsewhere. */
  button {
    line-height: 22px;
  }
`

export interface AddressFacts {
  /** The column that holds the address; absent until one is valid. */
  column?: Column
  subject?: CheckSubject
  facts?: ContractFacts
  failed: boolean
  retry: () => void
}

/** The first address among the values, and what its contract answers. */
export const useAddressFacts = (
  columns: Column[],
  values: SubmissionValues,
  chainId?: number,
): AddressFacts => {
  let column: Column | undefined
  let subject: CheckSubject | undefined
  for (const candidate of columns) {
    const value = values[candidate.label]
    if (!chainId || typeof value !== 'string') continue
    subject = checkSubject([{ type: candidate.type, value }], chainId)
    if (subject) {
      column = candidate
      break
    }
  }
  const { data, isError, refetch } = useContractFacts(subject)
  return {
    column,
    subject,
    facts: subject?.readable ? data : undefined,
    failed: isError,
    retry: () => void refetch(),
  }
}

/** The contract's own answers, as the text a field would hold. */
const answerOf = (facts: ContractFacts, fact: TokenFact) =>
  facts[fact] === undefined ? undefined : String(facts[fact])

/** "USD Coin (USDC), 6 decimals" */
const tokenLine = ({ name, symbol, decimals }: ContractFacts): string => {
  const called = name && symbol ? `${name} (${symbol})` : (name ?? symbol)
  return [
    called,
    // Decimals alone are no token: plenty of contracts answer a number.
    called && decimals !== undefined
      ? `${decimals} decimal${decimals === 1 ? '' : 's'}`
      : undefined,
  ]
    .filter(Boolean)
    .join(', ')
}

const textOf = (values: SubmissionValues, column: Column): string => {
  const value = values[column.label]
  return typeof value === 'string' ? value.trim() : ''
}

export const ContractNote = ({
  columns,
  values,
  address,
  disabled,
  onFill,
}: {
  columns: Column[]
  values: SubmissionValues
  address: AddressFacts
  disabled?: boolean
  onFill: (values: Record<string, string>) => void
}) => {
  const { subject, facts, failed, retry } = address
  // Always there, so a screen reader hears what arrives in it.
  const say = (children?: React.ReactNode) => (
    <Note role="status">{children && <Lines>{children}</Lines>}</Note>
  )
  if (!subject?.readable) return say()
  const network = shortNetworkName(subject.network)
  if (failed)
    return say(
      <Quiet>
        {network} did not answer, so this address is not checked.{' '}
        <TextButton type="button" onClick={retry}>
          Try again
        </TextButton>
      </Quiet>,
    )
  if (!facts) return say(<Quiet>Looking it up on {network}…</Quiet>)
  if (!facts.isContract)
    return say(
      // A plain address may well be a wallet; one that names its network is
      // on a list of contracts.
      address.column?.type === 'rich address' ? (
        <Flagged>
          No contract at this address on {network}. Is it the right network?
        </Flagged>
      ) : (
        <Quiet>No contract at this address on {network}.</Quiet>
      ),
    )

  const asked = tokenColumns(columns)
  const line = tokenLine(facts)
  const fill: Record<string, string> = {}
  const silent: TokenFact[] = []
  for (const fact of TOKEN_FACTS) {
    const column = asked?.[fact]
    if (!column) continue
    const answer = answerOf(facts, fact)
    if (answer === undefined) silent.push(fact)
    else if (textOf(values, column) === '') fill[column.label] = answer
  }
  return say(
    <>
      <Passed>
        {line ? `Found on ${network}: ${line}` : `Contract found on ${network}`}
        {Object.keys(fill).length > 0 && (
          <>
            {' '}
            <TextButton
              type="button"
              disabled={disabled}
              onClick={() => onFill(fill)}
            >
              Fill these in
            </TextButton>
          </>
        )}
      </Passed>
      {silent.length > 0 && (
        <Flagged>The contract gives no {listOf.format(silent)}</Flagged>
      )}
    </>,
  )
}

/** Under a chain's number, the chain it stands for: 43113 is not 43114. */
export const ChainNote = ({
  column,
  values,
}: {
  column: Column
  values: SubmissionValues
}) => {
  const chain = chainOfId(column.label, textOf(values, column))
  return chain ? (
    <Note>
      <Passed>{chain.name}</Passed>
    </Note>
  ) : null
}

/**
 * Under a name, a symbol or decimals that the contract says differently. For
 * a name it may be right to differ; decimals have one answer.
 */
export const ContractDifference = ({
  column,
  columns,
  values,
  facts,
  disabled,
  onFill,
}: {
  column: Column
  columns: Column[]
  values: SubmissionValues
  facts?: ContractFacts
  disabled?: boolean
  onFill: (values: Record<string, string>) => void
}) => {
  const asked = facts?.isContract ? tokenColumns(columns) : undefined
  const fact = TOKEN_FACTS.find((candidate) => asked?.[candidate] === column)
  const answer = fact && answerOf(facts!, fact)
  const typed = textOf(values, column)
  if (answer === undefined || !typed || typed === answer) return null
  const Line = fact === 'decimals' ? Flagged : Quiet
  return (
    <Note>
      <Line>
        The contract says “{answer}”.{' '}
        <TextButton
          type="button"
          disabled={disabled}
          onClick={() => onFill({ [column.label]: answer })}
        >
          Use it
        </TextButton>
      </Line>
    </Note>
  )
}
