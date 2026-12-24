/** The whole percent that `part` is of `whole`, never outside 0 to 100. */
export const percentOf = (part: number, whole: number): number =>
  Math.round((Math.min(Math.max(part, 0), whole) * 100) / whole)

/** Fewer than this and a share says more than it knows: 1 of 1 is no rate. */
const RATE_SAMPLE = 10
const integer = new Intl.NumberFormat('en-US')

/** How many of the decided challenges were won: "84% · 186 of 222". */
export const wonOfDecided = (won: number, decided: number): string => {
  const counts = `${integer.format(won)} of ${integer.format(decided)}`
  return decided < RATE_SAMPLE
    ? counts
    : `${percentOf(won, decided)}% · ${counts}`
}
