import React from 'react'
import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderWithProviders } from 'test/render'
import {
  LoadStateLine,
  isTrouble,
  loadState,
  type LoadState,
} from './load-state'

const base = {
  loaded: true,
  failed: false,
  unanswered: false,
  partial: false,
  live: true,
}

describe('loadState', () => {
  it('calls nothing live before the first load', () => {
    expect(loadState({ ...base, loaded: false, live: false })).toBe(
      'connecting',
    )
  })

  it('says the indexers are down when the first read failed', () => {
    expect(
      loadState({ ...base, loaded: false, failed: true, live: false }),
    ).toBe('down')
    expect(loadState({ ...base, unanswered: true })).toBe('down')
  })

  it('is live only for a recent load whose last read worked', () => {
    expect(loadState(base)).toBe('live')
    expect(loadState({ ...base, live: false })).toBe('aged')
    // A refresh failed: the figures shown are the older load's.
    expect(loadState({ ...base, failed: true })).toBe('aged')
  })

  it('says partial when some chain did not answer', () => {
    expect(loadState({ ...base, partial: true })).toBe('partial')
  })

  it('is trouble only when figures are missing', () => {
    expect(
      (['connecting', 'live', 'aged', 'partial', 'down'] as const).filter(
        isTrouble,
      ),
    ).toEqual(['partial', 'down'])
  })
})

const line = () => screen.getByRole('status').parentElement as HTMLElement

describe('LoadStateLine', () => {
  it('reads "Connecting", never "Live", while the first load runs', () => {
    renderWithProviders(<LoadStateLine state="connecting" />)
    expect(screen.getByRole('status')).toHaveTextContent(
      'Connecting to the indexers',
    )
    expect(line()).not.toHaveTextContent(/live/i)
    expect(line()).toHaveAttribute('data-state', 'connecting')
  })

  it('says the indexers are not answering when nothing loaded', () => {
    renderWithProviders(<LoadStateLine state="down" />)
    expect(screen.getByRole('status')).toHaveTextContent(
      'The indexers are not answering',
    )
    expect(line()).not.toHaveTextContent(/live/i)
  })

  it.each<[LoadState, boolean, string]>([
    ['live', false, 'Live'],
    ['aged', false, 'Not live'],
    ['aged', true, 'Refreshing'],
  ])(
    'a %s load (refreshing: %s) reads "%s" with its age after the state',
    (state, refreshing, word) => {
      renderWithProviders(
        <LoadStateLine
          state={state}
          refreshing={refreshing}
          updated="updated 2 min ago"
        />,
      )
      expect(screen.getByRole('status')).toHaveTextContent(word)
      // The age is outside the live region, so it is not read out each minute.
      expect(screen.getByRole('status')).not.toHaveTextContent('updated')
      expect(line()).toHaveTextContent('updated 2 min ago')
      expect(line()).toHaveAttribute('data-state', state)
    },
  )

  it('names the chains a partial load is missing', () => {
    renderWithProviders(<LoadStateLine state="partial" partialNames="Gnosis" />)
    expect(screen.getByRole('status')).toHaveTextContent(
      'Some Gnosis data did not load, so figures may be incomplete',
    )
  })
})
