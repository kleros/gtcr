import { describe, expect, it } from 'vitest'
import {
  READ_LISTS,
  readerNames,
  readersOf,
  rewardsNameOf,
} from './list-readers'

describe('who reads the lists', () => {
  it('has a source on the web behind every reader', () => {
    for (const { address, readers } of READ_LISTS) {
      expect(address).toMatch(/^0x[0-9a-f]{40}$/)
      for (const { name, use, source } of readers) {
        expect(name).not.toBe('')
        expect(use).not.toBe('')
        expect(source).toMatch(/^https:\/\//)
      }
    }
  })

  it('answers for one list on one chain, however its address is written', () => {
    const [tags] = READ_LISTS
    const upper = `0x${tags.address.slice(2).toUpperCase()}`
    expect(readersOf(100, upper)).toBe(tags.readers)
    expect(rewardsNameOf(100, upper)).toBe('Address Tags')
    expect(readersOf(1, tags.address)).toEqual([])
    expect(readersOf(undefined, tags.address)).toEqual([])
    expect(rewardsNameOf(100, `0x${'0'.repeat(40)}`)).toBeUndefined()
  })

  it('names them in a sentence', () => {
    const named = (...names: string[]) =>
      readerNames(names.map((name) => ({ name })))
    expect(named()).toBe('')
    expect(named('Ledger')).toBe('Ledger')
    expect(named('Ledger', 'Etherscan')).toBe('Ledger and Etherscan')
    expect(named('A', 'B', 'C')).toBe('A, B and C')
  })
})
