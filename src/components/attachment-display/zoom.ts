/** The widest a PDF page opens: a line of its text stays easy to follow. */
const PAGE_WIDTH = 920

/**
 * The zoom a PDF opens at. The library draws a page 100px narrower than its
 * viewer and then scales it: left at its own zoom, a policy took half of a
 * phone's width and could not be read without tapping "+" six times. Here
 * the page fills a phone, and stops at a comfortable width on a wide screen.
 */
export const pdfZoom = (viewer = 0): number => {
  const room = viewer - 100
  if (room <= 0) return 1
  return Math.round((Math.min(viewer, PAGE_WIDTH) / room) * 1000) / 1000
}
