import React from 'react'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { describeEntry } from 'utils/entry-name'
import { EntryWords, RowTag } from './entry-line'

const words = (props: React.ComponentProps<typeof EntryWords>) =>
  render(<EntryWords {...props} />).container.firstElementChild as HTMLElement

const TOKEN = describeEntry([
  {
    label: 'Address',
    value: 'eip155:100:0xddafbb505ad214d7b80b1f830fccc89b60fb7a83',
    type: 'rich address',
    identifier: true,
  },
  { label: 'Name', value: 'USD Coin', type: 'text', identifier: true },
  { label: 'Symbol', value: 'USDC', type: 'text', identifier: true },
])

describe('EntryWords', () => {
  it('leads with the entry’s name, then its address and its list', () => {
    expect(words({ entry: TOKEN, list: 'Kleros Tokens' })).toHaveTextContent(
      'USD Coin · USDC0xddaf…7a83 · Gnosis Chain · Kleros Tokens',
    )
  })

  it('leaves the list out where the page already says it', () => {
    expect(words({ entry: TOKEN })).not.toHaveTextContent('Kleros Tokens')
  })

  it('names the list, and says so, when no field could be read', () => {
    expect(words({ list: 'Kleros Tokens' })).toHaveTextContent(
      'Kleros TokensThis entry’s fields did not load',
    )
  })

  it('keeps what sets a row apart beside the name', () => {
    words({ entry: TOKEN, tag: <RowTag>Removal</RowTag> })
    expect(screen.getByText('Removal')).toBeInTheDocument()
  })
})
