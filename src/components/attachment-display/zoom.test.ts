import { describe, expect, it } from 'vitest'
import { pdfZoom } from './zoom'

/** What the library draws: a page 100px narrower than its viewer, scaled. */
const drawn = (viewer: number) => (viewer - 100) * pdfZoom(viewer)

describe('pdfZoom', () => {
  it('fills a phone with the page', () => {
    for (const viewer of [288, 343, 358, 398])
      expect(drawn(viewer)).toBeCloseTo(viewer, 0)
  })

  it('stops at a comfortable width on a wide screen', () => {
    expect(drawn(1232)).toBeCloseTo(920, 0)
    expect(drawn(2000)).toBeCloseTo(920, 0)
  })

  it('leaves a viewer it cannot measure at its own size', () => {
    expect(pdfZoom()).toBe(1)
    expect(pdfZoom(90)).toBe(1)
  })
})
