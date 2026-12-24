import { describe, expect, it } from 'vitest'
import { ItemTypes } from '@kleros/gtcr-encoder'
import { columnWidths, planColumn, statusWidth } from './entry-columns'
import type { V2Field } from './v2'

const column = (label: string, type: string): V2Field =>
  ({ label, type, isIdentifier: true }) as V2Field

const HASH = 'f8da03dd7fd7fb1158c79a5d48b43f9846b98984'
const SHORT = planColumn(column('Name', ItemTypes.TEXT), ['Uniswap', 'Celo'])
const ADDRESS = planColumn(column('Address', ItemTypes.RICH_ADDRESS), [])

const sum = ({
  lead,
  status,
  others,
  openList,
  open,
}: ReturnType<typeof columnWidths>) =>
  lead + status + openList + open + others.reduce((all, one) => all + one, 0)

describe('planColumn', () => {
  it('reads a column of commit hashes as one, though its type is text', () => {
    const commits = column('Commit hash', ItemTypes.TEXT)
    expect(planColumn(commits, [HASH, HASH]).kind).toBe('hash')
    // One hash pasted into a column of names does not make it one.
    expect(planColumn(commits, ['main', 'dev', HASH]).kind).toBe('words')
  })

  it('tells a chain id from any other number', () => {
    expect(
      planColumn(column('EVM Chain ID', ItemTypes.NUMBER), ['100']).kind,
    ).toBe('chain')
    expect(planColumn(column('Decimals', ItemTypes.NUMBER), ['18']).kind).toBe(
      'number',
    )
  })

  it('takes a link by its domain, unless the link names the entry', () => {
    const link = column('Repository', ItemTypes.LINK)
    const long = `https://github.com/kleros/${'a'.repeat(60)}`
    expect(planColumn(link, [long], { lead: true }).need).toBeGreaterThan(
      planColumn(link, [long]).need + 300,
    )
  })

  it('is not widened by one long name in many', () => {
    const names = [...Array.from({ length: 19 }, () => 'Celo'), 'x'.repeat(200)]
    expect(planColumn(column('Name', ItemTypes.TEXT), names).need).toBe(
      planColumn(column('Name', ItemTypes.TEXT), ['Celo']).need,
    )
  })
})

describe('statusWidth', () => {
  it('follows the longest status shown, within bounds and in steps', () => {
    const short = statusWidth(['Registered · 1 Dec 2026'])
    const long = statusWidth([
      'Registered · 1 Dec 2026',
      'Removal requested · 3d 11h to challenge',
    ])
    expect(short).toBe(208)
    expect(long).toBeGreaterThan(short)
    expect(statusWidth(['x'.repeat(400)])).toBe(304)
    // A countdown that loses a digit does not move the table.
    expect(statusWidth(['Submitted · 3d 10h to challenge'])).toBe(
      statusWidth(['Submitted · 3d 9h to challenge']),
    )
  })
})

describe('columnWidths', () => {
  const at = (width: number, over = {}) =>
    columnWidths({
      width,
      status: 224,
      lead: SHORT,
      beside: 38,
      others: [ADDRESS, SHORT],
      opensLists: false,
      ...over,
    })

  it('fills the table, and never asks for more than it has', () => {
    for (const width of [960, 1024, 1232, 1312]) {
      const widths = at(width)
      expect(widths.total).toBeLessThanOrEqual(width)
      expect(sum(widths)).toBeLessThanOrEqual(width)
      expect(width - sum(widths)).toBeLessThan(4)
    }
  })

  it('keeps each column’s least where the table is too narrow for them', () => {
    const widths = at(500)
    expect(widths.total).toBeGreaterThan(500)
    expect(sum(widths)).toBe(widths.total)
  })

  it('gives long names the width that shows them whole on a few lines', () => {
    const question = planColumn(
      column('Market name', ItemTypes.TEXT),
      ['What will be the rental price index on December 31? '.repeat(3)],
      { lead: true },
    )
    const names = at(1024).lead
    expect(at(1024, { lead: question }).lead).toBeGreaterThan(names)
    // Not at the cost of everything else on a small screen.
    expect(at(700, { lead: question, beside: 0 }).lead).toBeLessThan(700 * 0.45)
  })

  it('shows addresses whole only where every one of them fits', () => {
    expect(at(1024).whole).toBe(false)
    const roomy = at(1600)
    expect(roomy.whole).toBe(true)
    expect(roomy.others[0]).toBe(420)
  })

  it('widens for its longest word too, where there is room for all', () => {
    const symbols = planColumn(column('Symbol', ItemTypes.TEXT), [
      ...Array.from({ length: 19 }, () => 'CELO'),
      'PT-apyUSD-11FEB2027',
    ])
    const plain = at(1344).others[1]
    expect(at(1344, { others: [ADDRESS, symbols] }).others[1]).toBeGreaterThan(
      plain,
    )
    // Not where that would take the width from everything else.
    expect(sum(at(960, { others: [ADDRESS, symbols] }))).toBeLessThanOrEqual(
      960,
    )
  })

  it('narrows its words a little before the table scrolls sideways', () => {
    const least = at(500).total
    const tight = at(least - 40)
    expect(tight.total).toBeLessThanOrEqual(least - 40)
    // The status and the address keep theirs.
    expect(tight.status).toBe(224)
    expect(tight.others[0]).toBe(ADDRESS.least)
    expect(at(least - 200).total).toBe(least)
  })
})
