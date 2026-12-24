import { readFileSync } from 'node:fs'
import React from 'react'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { DRAWN_READERS, LOGOS, ReadersStrip } from './readers-strip'

describe('who reads the lists', () => {
  it('draws only products a list is known to be read by, with their source', () => {
    render(<ReadersStrip />)
    // A logo whose product no list names any more would go missing here.
    expect(DRAWN_READERS.map(({ name }) => name)).toEqual(
      LOGOS.map(({ name }) => name),
    )
    for (const { name, reader } of DRAWN_READERS)
      expect(
        screen.getByRole('link', { name: new RegExp(`^${name}: `) }),
      ).toHaveAttribute('href', reader.source)
  })

  it('is the same on the landing page, which is a page of its own', () => {
    const landing = new DOMParser().parseFromString(
      readFileSync('landing/index.html', 'utf8'),
      'text/html',
    )
    expect(
      [...landing.querySelectorAll('.readers a')].map((link) => [
        link.getAttribute('aria-label'),
        link.getAttribute('href'),
        /\/readers\/\w+\.png/.exec(link.innerHTML)?.[0],
      ]),
    ).toEqual(
      DRAWN_READERS.map(({ name, src, reader }) => [
        `${name}: ${reader.use} (opens in a new tab)`,
        reader.source,
        src,
      ]),
    )
  })
})
