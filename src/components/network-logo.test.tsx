import React from 'react'
import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderWithProviders } from 'test/render'
import { NetworkName, networkLogoUrl } from './network-logo'

describe('network logos', () => {
  it('has one for the networks the large lists use', () => {
    for (const id of ['1', '10', '56', '100', '137', '8453', '42161', '43114'])
      expect(networkLogoUrl(`eip155:${id}`), id).toBeTruthy()
  })

  it('has none for a network it does not know', () => {
    expect(networkLogoUrl('eip155:999999999')).toBeUndefined()
  })

  it('always writes the name beside the logo', () => {
    renderWithProviders(<NetworkName network="eip155:8453" name="Base" />)
    expect(screen.getByText('Base')).toBeInTheDocument()
  })
})
