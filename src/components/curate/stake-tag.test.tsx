import React from 'react'
import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderWithProviders } from 'test/render'
import { KindTag } from './stake-tag'

describe('KindTag', () => {
  it('marks Stake lists only, and says what the word means', () => {
    renderWithProviders(
      <>
        <KindTag kind="standard" />
        <KindTag kind="permanent" />
      </>,
    )
    expect(screen.getAllByText('Stake')).toHaveLength(1)
    expect(screen.getByText('Stake')).toHaveAttribute(
      'title',
      expect.stringMatching(/^Stake list: /),
    )
  })
})
