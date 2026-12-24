import React, { useMemo, useState } from 'react'
import styled from 'styled-components'
import { Link } from 'react-router-dom'
import {
  RELATED_LIMIT,
  useContractFacts,
  useRelatedEntries,
  useSubmitterRecord,
  type RelatedEntry,
} from 'hooks/use-entry-checks'
import {
  checkSubject,
  compareToken,
  tokenClaims,
  type SubmitterRecord,
  type TokenFact,
} from 'utils/entry-checks'
import { CurateIcon } from './icons'
import { FieldList, FieldRow, type EntryField } from './item-standard-fields'
import { SkeletonBlock, Small, StatusDot } from './primitives'

/*
 * What a machine can check about an entry, under what the submitter wrote:
 * is there a contract at the address, does the token answer with the same
 * name, symbol and decimals, does the address already sit on a Kleros list,
 * and how the submitter's earlier requests went. Every line is read live
 * from the chain or the indexer, and says so when it could not be: a check
 * that did not run never looks like one that passed.
 *
 * It never says whether the entry should be on the list. The listing policy
 * decides that, and a person reads it.
 */

const integer = new Intl.NumberFormat('en-US')
const listOf = new Intl.ListFormat('en-GB', { type: 'conjunction' })

export const Lines = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
`

const Line = styled.span<{ $tone?: 'good' | 'bad' | 'quiet' }>`
  display: flex;
  align-items: flex-start;
  gap: 8px;
  min-width: 0;
  color: ${({ $tone }) =>
    $tone === 'quiet' ? 'var(--color-muted)' : 'var(--color-text)'};

  > svg {
    flex: 0 0 auto;
    margin-top: 4px;
    color: ${({ $tone }) =>
      $tone === 'good'
        ? 'var(--status-registered)'
        : $tone === 'bad'
          ? 'var(--status-contested)'
          : 'var(--color-faint)'};
  }

  > span {
    min-width: 0;
    overflow-wrap: anywhere;
  }
`

const Related = styled(Link)`
  && {
    display: flex;
    align-items: baseline;
    gap: 8px;
    min-width: 0;
    color: var(--color-text);
    text-decoration: none;
  }

  > span:nth-child(2) {
    min-width: 0;
    overflow-wrap: anywhere;
  }

  /* A phone gives the name its line, and the list and status the next. */
  @media (max-width: 560px) {
    && {
      flex-wrap: wrap;
      gap: 0 8px;
    }

    > span:nth-child(2) {
      flex: 1 1 calc(100% - 20px);
    }

    > :last-child {
      padding-left: 16px;
    }
  }

  &&:hover > span:nth-child(2) {
    color: var(--color-primary);
    text-decoration: underline;
    text-underline-offset: 3px;
  }
`

const Record = styled(Link)`
  && {
    padding-block: 3px;
    color: var(--color-text);
    font-variant-numeric: tabular-nums;
    text-decoration: none;
  }

  &&:hover {
    color: var(--color-primary);
    text-decoration: underline;
    text-underline-offset: 3px;
  }
`

export const TextButton = styled.button`
  align-self: flex-start;
  min-height: 24px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--color-primary);
  font: inherit;
  font-size: var(--fs-small);
  font-weight: 500;
  cursor: pointer;

  &:hover:not(:disabled) {
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  &:disabled {
    color: var(--color-muted);
    cursor: not-allowed;
  }
`

const Section = styled.section`
  display: flex;
  flex-direction: column;
  padding-top: 18px;
  border-top: 1px solid var(--glass-border);
`

const Heading = styled.h2`
  margin: 0 0 3px;
  color: var(--color-text);
  font-family: var(--font-sans);
  font-size: var(--fs-body);
  line-height: 22px;
  font-weight: 500;
`

/** What these lines are worth, where they stand on an entry's page. */
const Note = styled.p`
  margin: 6px 0 0;
  color: var(--color-muted);
  font-size: var(--fs-small);
  line-height: var(--lh-small);
`

const Loading = () => (
  <SkeletonBlock
    $height="14px"
    $width="min(220px, 80%)"
    aria-label="Checking"
  />
)

export const Quiet = ({ children }: { children: React.ReactNode }) => (
  <Line $tone="quiet">
    <span>{children}</span>
  </Line>
)

const Failed = ({
  children,
  onRetry,
}: {
  children: React.ReactNode
  onRetry: () => void
}) => (
  <Quiet>
    {children}{' '}
    <TextButton type="button" onClick={onRetry}>
      Try again
    </TextButton>
  </Quiet>
)

export const Passed = ({ children }: { children: React.ReactNode }) => (
  <Line $tone="good">
    <CurateIcon name="check" size={14} />
    <span>{children}</span>
  </Line>
)

export const Flagged = ({ children }: { children: React.ReactNode }) => (
  <Line $tone="bad">
    <CurateIcon name="dispute" size={14} />
    <span>{children}</span>
  </Line>
)

const capitalise = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1)

const named = (facts: TokenFact[]) => capitalise(listOf.format(facts))

/** "1,185 requests · 23 challenged · 2 lost" */
export const recordLine = (record: SubmitterRecord): string => {
  const count = `${integer.format(record.requests)}${record.capped ? '+' : ''}`
  const parts = [`${count} ${record.requests === 1 ? 'request' : 'requests'}`]
  parts.push(
    record.challenged === 0
      ? 'never challenged'
      : `${integer.format(record.challenged)} challenged`,
  )
  if (record.challenged > 0)
    parts.push(
      record.lost === 0 ? 'none lost' : `${integer.format(record.lost)} lost`,
    )
  return parts.join(' · ')
}

/** How many related entries a page shows before "n more". */
const RELATED_SHOWN = 4

const RelatedLines = ({ entries }: { entries: RelatedEntry[] }) => {
  const [all, setAll] = useState(false)
  const shown = all ? entries : entries.slice(0, RELATED_SHOWN)
  return (
    <>
      {shown.map((entry) => (
        <Related key={entry.key} to={entry.href} title={entry.status.label}>
          <StatusDot $tone={entry.status.tone} aria-hidden />
          <span>{entry.name.text}</span>
          <Small $muted>
            {entry.list ? `${entry.list} · ` : ''}
            {entry.status.label.toLowerCase()}
          </Small>
        </Related>
      ))}
      {entries.length > RELATED_SHOWN && (
        <TextButton
          type="button"
          aria-expanded={all}
          onClick={() => setAll((open) => !open)}
        >
          {all
            ? 'Show fewer'
            : `${entries.length - RELATED_SHOWN}${
                entries.length >= RELATED_LIMIT - 1 ? '+' : ''
              } more`}
        </TextButton>
      )}
    </>
  )
}

export interface EntryChecksProps {
  fields: EntryField[]
  /** The list's chain: where a plain address lives. */
  chainId: number
  /** The entry itself, left out of "Same address". */
  registry?: string
  itemID?: string
  /** Who made the latest request; left out where the record is not kept. */
  requester?: string
  requesterName?: string
}

/** The rows alone, for a page that names them itself. */
export const EntryChecks = ({
  fields,
  chainId,
  registry,
  itemID,
  requester,
  requesterName = 'submitter',
}: EntryChecksProps) => {
  const subject = useMemo(
    () => checkSubject(fields, chainId),
    [fields, chainId],
  )
  const claims = useMemo(() => tokenClaims(fields), [fields])
  const contract = useContractFacts(subject)
  const related = useRelatedEntries(subject?.address, chainId, {
    registry,
    itemID,
  })
  const record = useSubmitterRecord(requester, chainId)

  if (!subject && !requester) return null
  const facts = contract.data
  const token =
    claims && facts?.isContract ? compareToken(claims, facts) : undefined

  return (
    <FieldList>
      {subject && (
        <FieldRow>
          <dt>Contract</dt>
          <dd>
            {!subject.readable ? (
              <Quiet>Not checked on {subject.network}</Quiet>
            ) : contract.isError ? (
              <Failed onRetry={() => void contract.refetch()}>
                {subject.network} did not answer.
              </Failed>
            ) : !facts ? (
              <Loading />
            ) : facts.isContract ? (
              <Passed>Found on {subject.network}</Passed>
            ) : (
              <Flagged>
                No contract at this address on {subject.network}
              </Flagged>
            )}
          </dd>
        </FieldRow>
      )}
      {token && (
        <FieldRow>
          <dt>Token</dt>
          <dd>
            <Lines>
              {token.same.length > 0 && (
                <Passed>
                  {named(token.same)}{' '}
                  {token.same.length === 1 ? 'matches' : 'match'} the contract
                </Passed>
              )}
              {token.different.map(({ fact, onChain }) => (
                <Flagged key={fact}>
                  The contract’s {fact} {fact === 'decimals' ? 'are' : 'is'}{' '}
                  <b>{onChain}</b>
                </Flagged>
              ))}
              {token.silent.length > 0 && (
                <Flagged>
                  The contract gives no {listOf.format(token.silent)}
                </Flagged>
              )}
            </Lines>
          </dd>
        </FieldRow>
      )}
      {subject && (
        <FieldRow>
          <dt>Same address</dt>
          <dd>
            {related.isError ? (
              <Failed onRetry={() => void related.refetch()}>
                The search did not answer.
              </Failed>
            ) : !related.data ? (
              <Loading />
            ) : related.data.length === 0 ? (
              <Quiet>No other entry on Standard lists</Quiet>
            ) : (
              <Lines>
                <RelatedLines entries={related.data} />
              </Lines>
            )}
          </dd>
        </FieldRow>
      )}
      {requester && (record.data || !record.isError) && (
        <FieldRow>
          <dt>{capitalise(requesterName)}</dt>
          <dd>
            {record.data ? (
              <Record
                to={`/address/${requester.toLowerCase()}`}
                title={`${requester} · Curate profile`}
              >
                {recordLine(record.data)}
              </Record>
            ) : (
              <Loading />
            )}
          </dd>
        </FieldRow>
      )}
    </FieldList>
  )
}

/**
 * The checks as the entry page shows them, under the entry's own fields.
 * Nothing at all for an entry with nothing to check.
 */
export const EntryChecksSection = (props: EntryChecksProps) => {
  const subject = checkSubject(props.fields, props.chainId)
  if (!subject && !props.requester) return null
  return (
    <Section aria-labelledby="entry-checks">
      <Heading id="entry-checks">Checks</Heading>
      <EntryChecks {...props} />
      <Note>
        Read live from the chain and from Kleros lists. The listing policy has
        the last word.
      </Note>
    </Section>
  )
}

export default EntryChecks
