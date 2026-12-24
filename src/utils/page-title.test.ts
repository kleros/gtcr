import { describe, expect, it } from 'vitest'
import { unnamedTitle } from './page-title'

describe('unnamedTitle', () => {
  it('says which list or entry a tab holds before its name has loaded', () => {
    expect(
      unnamedTitle('List', '0xee1502e29795ef6c2d60f8d7120596abe3bad990'),
    ).toBe('List 0xee15…d990 | Kleros Curate')
    expect(unnamedTitle('Entry', `0x3f1e${'0'.repeat(56)}2dfc`)).toBe(
      'Entry 0x3f1e…2dfc | Kleros Curate',
    )
  })

  it('is the site’s name when the address names nothing', () => {
    expect(unnamedTitle('List', undefined)).toBe('Kleros Curate')
    expect(unnamedTitle('Entry', '')).toBe('Kleros Curate')
  })
})
