import React from 'react'
import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderWithProviders } from 'test/render'
import {
  Figures,
  bountyTotal,
  openMoney,
  paidIn,
  sharePercent,
} from './figures'
import type { UsdPrice } from './prices'
import type { BountyCoin } from './view'

const NOW = 1_795_600_000
const XDAI = 10n ** 18n
const price = (usd: number): UsdPrice => ({
  usd,
  updatedAt: NOW,
  staleAfter: NOW + 86_400,
  pair: 'TEST / USD',
})

const coin = (changes: Partial<BountyCoin> = {}): BountyCoin =>
  ({
    key: '100:native',
    chainId: 100,
    symbol: 'xDAI',
    decimals: 18,
    stake: false,
    paid: 3,
    value: 1_000,
    ...changes,
  }) as BountyCoin

describe('sharePercent', () => {
  it('rounds to a whole percent, inside its bounds', () => {
    expect(sharePercent(985, 1_000)).toBe(99)
    expect(sharePercent(984, 1_000)).toBe(98)
    expect(sharePercent(-3, 10)).toBe(0)
    expect(sharePercent(12, 10)).toBe(100)
  })
})

describe('bountyTotal', () => {
  const prices = { '100:native': price(1), '1:native': price(2_000) }

  it('adds the coins at their prices', () => {
    expect(
      bountyTotal(
        [coin(), coin({ key: '1:native', chainId: 1, value: 2 })],
        prices,
      ),
    ).toBe(5_000)
  })

  it('is not known from a part: no price, no token, nothing paid', () => {
    expect(bountyTotal([coin()], {})).toBeUndefined()
    expect(
      bountyTotal([coin(), coin({ decimals: undefined })], prices),
    ).toBeUndefined()
    expect(bountyTotal([coin({ paid: 0 })], prices)).toBeUndefined()
  })
})

describe('paidIn', () => {
  it('names the coins and the chains they were paid on', () => {
    expect(
      paidIn([
        coin(),
        coin({ key: '1:native', chainId: 1, symbol: 'ETH' }),
        coin({ key: '100:0xb', symbol: 'PNK', stake: true }),
      ]),
    ).toBe('In xDAI, ETH and other ERC-20 tokens, on Gnosis and Ethereum.')
  })
})

describe('openMoney', () => {
  it('is dollars once every coin has a price, with the coins behind it', () => {
    const money = openMoney(
      { 100: 90n * XDAI, 1: XDAI / 2n },
      { '100:native': price(1), '1:native': price(2_000) },
    )
    expect(money?.text).toBe('$1.09K')
    expect(money?.tip).toMatch(/0\.5 ETH on Ethereum and 90 xDAI on Gnosis, at/)
  })

  it('is the coins themselves when one has no price', () => {
    expect(
      openMoney({ 100: 90n * XDAI, 1: XDAI }, { '100:native': price(1) })?.text,
    ).toBe('1 ETH + 90 xDAI')
  })

  it('is nothing when nothing is open', () => {
    expect(openMoney({ 100: 0n }, {})).toBeUndefined()
  })
})

/* ---------- The strip ---------- */

type Props = React.ComponentProps<typeof Figures>
const FIGURES: NonNullable<Props['figures']> = {
  inWindow: 361,
  pastWindow: 0,
  inWindowDeposits: { 100: 10_830n * XDAI },
  windowsKnown: true,
  unchallenged: 361,
  unchallengedCapped: false,
  inCourt: 4,
  inCourtCapped: false,
  entries: 21_000,
  entriesAllTime: 23_000,
  classicCapped: false,
  registries: 600,
  verified: 40,
}
const RECORD = {
  capped: false,
  missing: [],
  loaded: [100],
  rulings: 400,
  listedRulings: 380,
  listedWon: 300,
  challenged: 460,
  challengedPartial: false,
  coins: [coin()],
} as unknown as NonNullable<Props['record']>

const strip = (props: Partial<Props> = {}) => {
  renderWithProviders(
    <Figures
      figures={FIGURES}
      unknown={false}
      record={RECORD}
      prices={{ '100:native': price(1) }}
      pricesSettled
      transit={{ usd: 2_690_000, requests: 40_000 }}
      transitFailed={false}
      verifiedHref="/browse?trust=verified"
      reviewHref="/review"
      {...props}
    />,
  )
  return screen.getByRole('region', { name: 'Kleros Curate in figures' })
}

describe('Figures', () => {
  it('says what each figure means, and leads to what can be done', () => {
    const figures = strip()
    expect(figures).toHaveTextContent('98% never disputed')
    expect(figures).toHaveTextContent('40 Kleros Verified')
    expect(figures).toHaveTextContent('$10.8K up for grabs')
    expect(
      within(figures).getByRole('link', {
        name: 'Review the entries open to challenge',
      }),
    ).toHaveAttribute('href', '/review')
    expect(
      within(figures).getByRole('link', {
        name: 'Browse the Kleros Verified lists',
      }),
    ).toHaveAttribute('href', '/browse?trust=verified')
  })

  it('shows no count of what did not load', () => {
    const figures = strip({ unknown: true })
    expect(within(figures).getAllByText('—').length).toBeGreaterThanOrEqual(4)
    expect(figures).not.toHaveTextContent('never disputed')
  })

  it('leaves the undisputed share out when a dispute could be missing', () => {
    expect(
      strip({
        record: { ...RECORD, challengedPartial: true } as Props['record'],
      }),
    ).not.toHaveTextContent('never disputed')
  })

  it('and when the oldest entries were not all counted', () => {
    expect(
      strip({ figures: { ...FIGURES, classicCapped: true } }),
    ).not.toHaveTextContent('never disputed')
  })

  it('claims nothing is up for grabs when the periods are not known', () => {
    const figures = strip({ figures: { ...FIGURES, windowsKnown: false } })
    expect(figures).toHaveTextContent('Unchallenged')
    expect(figures).toHaveTextContent('Challenge periods not read')
    expect(figures).not.toHaveTextContent('up for grabs')
  })

  it('marks a count that stopped at its limit', () => {
    const figures = strip({
      figures: { ...FIGURES, unchallengedCapped: true },
    })
    expect(figures).toHaveTextContent('$10.8K+ up for grabs')
  })
})
