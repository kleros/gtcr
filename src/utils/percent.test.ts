import { describe, expect, it } from 'vitest'
import { percentOf, wonOfDecided } from './percent'

describe('percentOf', () => {
  it('rounds to whole percents and stays between 0 and 100', () => {
    expect(percentOf(985, 1_000)).toBe(99)
    expect(percentOf(984, 1_000)).toBe(98)
    expect(percentOf(-3, 10)).toBe(0)
    expect(percentOf(12, 10)).toBe(100)
  })
})

describe('wonOfDecided', () => {
  it('leads with the rate, and keeps the counts behind it', () => {
    expect(wonOfDecided(186, 222)).toBe('84% · 186 of 222')
    expect(wonOfDecided(1_200, 2_400)).toBe('50% · 1,200 of 2,400')
  })

  it('gives no rate for a handful of rulings', () => {
    expect(wonOfDecided(1, 1)).toBe('1 of 1')
  })
})
