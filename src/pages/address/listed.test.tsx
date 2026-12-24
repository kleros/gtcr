import { describe, expect, it } from 'vitest'
import type { RelatedEntry } from 'hooks/use-entry-checks'
import { groupByList, richAddressOf } from './listed'

const ADDRESS = `0x${'a'.repeat(40)}`
const entry = (
  id: string,
  list: string,
  tone = 'registered',
  networkId: string | undefined = 'eip155:1',
) =>
  ({
    key: id,
    chainId: 100,
    registry: `0x${list}`,
    list,
    status: { tone, label: tone },
    name: { text: id, networkId },
  }) as unknown as RelatedEntry

describe('what the lists say about an address', () => {
  it('comes by list, the fewest first, what is in force on top', () => {
    const groups = groupByList(
      [
        entry('a.org', 'domains', 'off'),
        entry('b.org', 'domains', 'window'),
        entry('Router', 'tags'),
        entry('c.org', 'domains'),
      ],
      ADDRESS,
    )
    expect(
      groups.map(({ title, entries }) => [
        title,
        entries.map(({ key }) => key),
      ]),
    ).toEqual([
      ['tags', ['Router']],
      ['domains', ['c.org', 'b.org', 'a.org']],
    ])
    expect(groups[0].href).toBe(`/tcr/100/0xtags?q=${ADDRESS}`)
  })

  it('knows the network of a new entry only when every entry agrees', () => {
    const one = entry('1', 'tags')
    expect(richAddressOf(ADDRESS, [one, one])).toBe(`eip155:1:${ADDRESS}`)
    expect(
      richAddressOf(ADDRESS, [one, entry('2', 'tags', 'off', 'eip155:10')]),
    ).toBeUndefined()
    expect(richAddressOf(ADDRESS, [])).toBeUndefined()
  })
})
