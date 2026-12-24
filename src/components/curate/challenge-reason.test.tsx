import React from 'react'
import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/react'
import { renderWithProviders } from 'test/render'
import { ChallengeReason, challengeReason } from './challenge-reason'

const evidence = (txHash: string, title?: string, description?: string) => ({
  txHash,
  title,
  description,
})

describe('challengeReason', () => {
  it('is the evidence filed by the challenge itself, whatever came after', () => {
    expect(
      challengeReason({
        txHashChallenge: '0xAB',
        evidenceGroup: {
          evidences: [
            evidence('0xcd', 'A later reply'),
            evidence('0xab', 'Duplicate', 'Already listed.'),
          ],
        },
      }),
    ).toMatchObject({ title: 'Duplicate', description: 'Already listed.' })
  })

  it('says nothing when the challenge came with no words', () => {
    const evidenceGroup = {
      evidences: [evidence('0xab'), evidence('0xcd', 'x')],
    }
    expect(challengeReason({ txHashChallenge: '0xab', evidenceGroup })).toBe(
      undefined,
    )
    expect(challengeReason({ evidenceGroup })).toBe(undefined)
    expect(challengeReason({ txHashChallenge: '0xab' })).toBe(undefined)
  })
})

describe('ChallengeReason', () => {
  it('shows the words as plain text, with the way to the whole evidence', () => {
    renderWithProviders(
      <ChallengeReason
        reason={{ title: 'Duplicate', description: '<b>x</b>' }}
      />,
    )
    expect(screen.getByRole('heading', { name: 'Duplicate' })).toBeVisible()
    expect(screen.getByText('<b>x</b>')).toBeVisible()
    expect(
      screen.getByRole('button', { name: 'Read the evidence' }),
    ).toBeVisible()
  })
})
