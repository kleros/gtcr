import React from 'react'
import styled from 'styled-components'
import { scrollToEvidenceHistory } from 'components/inline-evidence-composer'
import { Button, Label } from './primitives'

/*
 * Why the entry is in court, in the challenger's own words, beside the
 * clock: the first thing a reader of a disputed entry asks. Only its opening
 * lines, as plain text; the whole of it, with its file, is in the history.
 */

const Box = styled.section`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
  min-width: 0;

  @media (max-width: 1000px) {
    order: 2;
    margin: 0 32px 24px;
  }

  @media (max-width: 720px) {
    margin: 0 18px 20px;
  }
`

const Heading = styled.h2`
  margin: 0;
  color: var(--color-text);
  font-family: var(--font-sans);
  font-size: var(--fs-body);
  line-height: 22px;
  font-weight: 500;
  overflow-wrap: anywhere;
`

const Words = styled.p`
  display: -webkit-box;
  margin: 0;
  overflow: hidden;
  color: var(--color-muted);
  font-size: var(--fs-small);
  line-height: var(--lh-small);
  overflow-wrap: anywhere;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 5;
`

const Read = styled(Button)`
  margin: 2px 0 0 -15px;
`

export interface Reason {
  title?: string | null
  description?: string | null
}

/** The evidence filed by the challenge's own transaction, if it had any. */
export const challengeReason = (entry: object): Reason | undefined => {
  const request = entry as {
    txHashChallenge?: string | null
    evidenceGroup?: { evidences?: ({ txHash?: string } & Reason)[] }
  }
  const hash = request.txHashChallenge?.toLowerCase()
  if (!hash) return undefined
  const filed = request.evidenceGroup?.evidences?.find(
    (evidence) => evidence.txHash?.toLowerCase() === hash,
  )
  return filed?.title || filed?.description ? filed : undefined
}

export const ChallengeReason = ({ reason }: { reason?: Reason }) =>
  reason ? (
    <Box aria-label="Why it was challenged">
      <Label $tone="faint">Why it was challenged</Label>
      {reason.title && <Heading>{reason.title}</Heading>}
      {reason.description && <Words>{reason.description}</Words>}
      <Read
        type="button"
        $variant="ghost"
        $size="sm"
        onClick={scrollToEvidenceHistory}
      >
        Read the evidence
      </Read>
    </Box>
  ) : null
