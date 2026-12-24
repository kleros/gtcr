/**
 * A term inside an ILIKE pattern, its wildcards taken literally: every
 * search of the indexer's keywords asks the same way.
 */
export const likePattern = (term: string) =>
  `%${term.replace(/[\\%_]/g, (char) => `\\${char}`)}%`
