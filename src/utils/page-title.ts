/**
 * What the browser tab says of a list or an entry until its name has loaded,
 * or when it never does: which one it is, so tabs opened side by side can be
 * told apart from the start.
 */
export const unnamedTitle = (kind: 'List' | 'Entry', id?: string): string =>
  id
    ? `${kind} ${id.slice(0, 6)}…${id.slice(-4)} | Kleros Curate`
    : 'Kleros Curate'
