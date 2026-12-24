import React from 'react'
import { fireEvent, render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useShortcuts } from './shortcuts'

const Page = ({ run, covered }: { run: () => void; covered: boolean }) => {
  useShortcuts([{ keys: ['j'], label: 'Next entry', run }], !covered)
  return null
}

describe('One key per action', () => {
  it('acts on the page, and never on one that is covered', () => {
    const run = vi.fn()
    const { rerender } = render(<Page run={run} covered={false} />)
    fireEvent.keyDown(window, { key: 'j' })
    expect(run).toHaveBeenCalledTimes(1)

    rerender(<Page run={run} covered />)
    fireEvent.keyDown(window, { key: 'j' })
    expect(run).toHaveBeenCalledTimes(1)
  })
})
