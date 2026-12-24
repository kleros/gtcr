import React from 'react'
import { cleanup, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderWithProviders } from 'test/render'
import {
  HeroFigures,
  HoldFigures,
  bountyTotal,
  openMoney,
  paidIn,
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
    expect(money?.exact).toBe('≈$1,090')
    expect(money?.tip).toMatch(/0\.5 ETH on Ethereum and 90 xDAI on Gnosis, at/)
  })

  it('is the coins themselves when one has no price', () => {
    expect(
      openMoney({ 100: 90n * XDAI, 1: XDAI }, { '100:native': price(1) })?.text,
    ).toBe('1 ETH + 90 xDAI')
  })

  it('shows cents under a hundred dollars, and coins when it is no money', () => {
    const prices = { '100:native': price(1) }
    expect(openMoney({ 100: 30n * XDAI }, prices)?.exact).toBe('≈$30.00')
    expect(openMoney({ 100: XDAI / 1000n }, prices)?.exact).toBe('0.001 xDAI')
  })

  it('is nothing when nothing is open', () => {
    expect(openMoney({ 100: 0n }, {})).toBeUndefined()
  })
})

/* ---------- On the page ---------- */

type HoldProps = React.ComponentProps<typeof HoldFigures>
type HeroProps = React.ComponentProps<typeof HeroFigures>
const FIGURES: NonNullable<HoldProps['figures']> = {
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
  won: 243,
  winners: 90,
} as unknown as NonNullable<HoldProps['record']>

const holds = (props: Partial<HoldProps> = {}) => {
  renderWithProviders(
    <HoldFigures
      figures={FIGURES}
      unknown={false}
      record={RECORD}
      closesIn="3h 54m"
      verifiedHref="/browse?trust=verified"
      reviewHref="/review"
      {...props}
    />,
  )
  return screen.getByRole('region', { name: 'What the lists hold' })
}

const money = (props: Partial<HeroProps> = {}) => {
  renderWithProviders(
    <HeroFigures
      figures={FIGURES}
      record={RECORD}
      prices={{ '100:native': price(1) }}
      pricesSettled
      transit={{ usd: 2_690_000, requests: 40_000 }}
      transitFailed={false}
      reviewHref="/review"
      {...props}
    />,
  )
  return screen.getByRole('region', { name: 'The money on Kleros Curate' })
}

describe('HoldFigures', () => {
  it('says what each figure means, and leads to what can be done', () => {
    const figures = holds()
    expect(figures).toHaveTextContent('98% never disputed')
    expect(figures).toHaveTextContent('40 Kleros Verified')
    expect(figures).toHaveTextContent('Next closes in 3h 54m')
    expect(figures).toHaveTextContent('Challengers win 79%')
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
    const figures = holds({ unknown: true })
    expect(within(figures).getAllByText('—')).toHaveLength(4)
    expect(figures).not.toHaveTextContent('never disputed')
  })

  it('leaves the undisputed share out when a dispute could be missing', () => {
    expect(
      holds({
        record: { ...RECORD, challengedPartial: true } as HoldProps['record'],
      }),
    ).not.toHaveTextContent('never disputed')
  })

  it('and when the oldest entries were not all counted', () => {
    expect(
      holds({ figures: { ...FIGURES, classicCapped: true } }),
    ).not.toHaveTextContent('never disputed')
  })

  it('claims no deadline when the challenge periods are not known', () => {
    const figures = holds({ figures: { ...FIGURES, windowsKnown: false } })
    expect(figures).toHaveTextContent('Unchallenged')
    expect(figures).toHaveTextContent('Challenge periods not read')
    expect(figures).not.toHaveTextContent('Next closes')
  })

  it('says so when nothing is open', () => {
    expect(
      holds({ figures: { ...FIGURES, inWindow: 0 }, closesIn: undefined }),
    ).toHaveTextContent('None right now')
  })
})

describe('HeroFigures', () => {
  it('gives the three sums, and the one that can be won leads on', () => {
    const sums = money()
    expect(sums).toHaveTextContent('$2.69M')
    expect(sums).toHaveTextContent('in 40,000 requests')
    expect(sums).toHaveTextContent('by 90 challengers')
    expect(
      within(sums).getByRole('link', {
        name: /\$10\.8K.*review the entries open to challenge/,
      }),
    ).toHaveAttribute('href', '/review')
  })

  it('marks a sum that stopped at its limit', () => {
    expect(
      money({ figures: { ...FIGURES, unchallengedCapped: true } }),
    ).toHaveTextContent('$10.8K+')
  })

  it('leaves out what is up for grabs when nothing is, or nobody knows', () => {
    expect(
      money({ figures: { ...FIGURES, inWindow: 0, inWindowDeposits: {} } }),
    ).not.toHaveTextContent('Up for grabs')
    cleanup()
    expect(
      money({ figures: { ...FIGURES, windowsKnown: false } }),
    ).not.toHaveTextContent('Up for grabs')
  })

  it('counts the bounties when a coin has no price', () => {
    const sums = money({ prices: {} })
    expect(sums).toHaveTextContent('243')
    expect(sums).toHaveTextContent('10,830 xDAI')
  })

  it('says what did not load rather than a lower sum', () => {
    const sums = money({
      transit: undefined,
      transitFailed: true,
      record: { ...RECORD, missing: [1] } as HeroProps['record'],
      prices: {},
    })
    expect(within(sums).getAllByText('—')).toHaveLength(2)
    expect(sums).toHaveTextContent('Ethereum did not load')
  })
})
