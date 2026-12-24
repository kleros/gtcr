import { ItemTypes } from '@kleros/gtcr-encoder'
import { chainOfId, shortNetworkName } from 'utils/rich-address'
import { displayableValue } from 'utils/display-value'
import type { V2Field } from './v2'

/*
 * What each column of a list's table holds, and the room it gets. A column's
 * type says most of it; two things only its values can: a text column of
 * commit hashes is read by its ends, and a number called "chain id" names a
 * network. Columns whose width is known (an address, a number, a hash) take
 * that much, and the first column what its names need on a few lines. What is
 * left goes first to the columns whose words would be cut short, then to
 * addresses in full, then to all the words alike.
 */

export type ColumnKind =
  | 'image'
  | 'list'
  | 'address'
  | 'hash'
  | 'chain'
  | 'number'
  | 'words'

const typeOf = (field: V2Field) =>
  typeof field.type === 'string' ? field.type.toLowerCase() : ''

const LINK = ItemTypes.LINK.toLowerCase()
const BARE = ItemTypes.ADDRESS.toLowerCase()
const KINDS: Record<string, ColumnKind> = {
  [ItemTypes.IMAGE.toLowerCase()]: 'image',
  [ItemTypes.GTCR_ADDRESS.toLowerCase()]: 'list',
  [ItemTypes.ADDRESS.toLowerCase()]: 'address',
  [ItemTypes.RICH_ADDRESS.toLowerCase()]: 'address',
  [ItemTypes.NUMBER.toLowerCase()]: 'number',
}

/** A commit hash, a key: hexadecimal, and too long to be a word or a year. */
export const isHashText = (value?: string): value is string =>
  !!value && /^(0x)?[0-9a-f]{32,}$/i.test(value.trim())

const textOf = (value: unknown): string => {
  const shown = displayableValue(value)
  return shown === undefined || shown === null ? '' : String(shown).trim()
}

/* The least each kind of column takes, its padding included. An address is
   counted with its network's logo. */
const LEAST: Record<ColumnKind, number> = {
  image: 88,
  list: 260,
  address: 204,
  hash: 188,
  chain: 164,
  number: 124,
  words: 170,
}
const BARE_ADDRESS = 152
/** The first column's least; for long names, up to the most and the share. */
const LEAD = 260
const LEAD_MOST = 400
const LEAD_SHARE = 0.42
/** The lines a name wraps to before it is cut, and what wrapping wastes. */
export const NAME_LINES = 4
const WRAPPED = 0.9
const OPEN_LIST = 124
const OPEN = 52
/** A network's logo, a whole address and its two controls. */
const WHOLE_ADDRESS = 420
/** A character of a row's text, a little generous, and a cell's padding. */
const CHARACTER = 7.4
const PADDING = 32
/** The logo before a network's name, the space after it, and the padding. */
const CHAIN_MARK = 62
/** The status is set smaller, after a dot; its column keeps to these. */
const STATUS_CHARACTER = 6.7
const STATUS_DOT = 16
const STATUS_LEAST = 208
const STATUS_MOST = 304

/**
 * The status column's width for the longest of the statuses shown ("Removal
 * requested · 3d 8h to challenge"), in steps, so a countdown that loses a
 * digit does not move the table.
 */
export const statusWidth = (texts: string[]): number => {
  const longest = texts.reduce((most, text) => Math.max(most, text.length), 0)
  const need = longest * STATUS_CHARACTER + STATUS_DOT + PADDING
  return Math.min(
    STATUS_MOST,
    Math.max(STATUS_LEAST, Math.ceil(need / 16) * 16),
  )
}

export interface ColumnPlan {
  kind: ColumnKind
  /** The least it takes, and what its longest usual text takes on one line. */
  least: number
  need: number
}

/**
 * What a column holds, from its type and the values the page has for it. The
 * need is that of nine texts in ten, so one long name does not widen a page.
 */
export const planColumn = (
  column: V2Field,
  values: unknown[],
  { lead = false }: { lead?: boolean } = {},
): ColumnPlan => {
  const said = values.map(textOf).filter(Boolean)
  const of = (kind: ColumnKind, least = LEAST[kind]): ColumnPlan => ({
    kind,
    least,
    need: least,
  })
  const type = typeOf(column)
  const kind = KINDS[type] ?? 'words'
  if (type === BARE) return of('address', BARE_ADDRESS)
  if (kind === 'number') {
    // "Avalanche 43114": as wide as the longest of the networks shown.
    const named = said.flatMap((value) => {
      const chain = chainOfId(column.label, value)
      return chain ? [`${shortNetworkName(chain.name)} ${chain.id}`.length] : []
    })
    return named.length > 0
      ? of(
          'chain',
          Math.max(
            LEAST.chain,
            Math.ceil(Math.max(...named) * STATUS_CHARACTER) + CHAIN_MARK,
          ),
        )
      : of('number')
  }
  if (kind !== 'words') return of(kind)
  // Anyone can type anything into a text column: most of it decides.
  if (said.filter(isHashText).length > said.length / 2) return of('hash')
  const lengths = said
    .map((value) => {
      if (type !== LINK) return value.length
      const [host, ...path] = value.replace(/^https?:\/\//i, '').split('/')
      // A link beside a name is read by its domain; one that names the entry
      // is read whole. Three more for its arrow.
      return (lead ? [host, ...path].join('/') : host).length + 3
    })
    .sort((a, b) => a - b)
  const usual = lengths[Math.max(0, Math.ceil(lengths.length * 0.9) - 1)] ?? 0
  return {
    kind,
    least: LEAST.words,
    need: Math.ceil(usual * CHARACTER) + PADDING,
  }
}

/** The first column's least: long names get the width that shows them whole. */
const leadLeast = ({ kind, need }: ColumnPlan, width: number): number => {
  if (kind === 'image') return LEAST.image
  const wrapped = (need - PADDING) / (NAME_LINES * WRAPPED) + PADDING
  const most = Math.max(LEAD, Math.min(LEAD_MOST, width * LEAD_SHARE))
  return Math.ceil(Math.min(most, Math.max(LEAD, wrapped)))
}

export interface ColumnWidths {
  lead: number
  status: number
  others: number[]
  openList: number
  open: number
  /** The least the table can be; narrower than this it scrolls sideways. */
  total: number
  /** The address columns fit whole addresses. */
  whole: boolean
  /** So does the first column, when it is one. */
  wholeLead: boolean
}

/** Every column's width in a table `width` wide (0 while it is not known). */
export const columnWidths = ({
  width,
  status,
  lead,
  beside,
  others,
  opensLists,
}: {
  width: number
  /** The status column's (statusWidth). */
  status: number
  /** The first column; none on a list without columns. */
  lead?: ColumnPlan
  /** What stands beside the first column's value: a picture, a link out. */
  beside: number
  others: ColumnPlan[]
  opensLists: boolean
}): ColumnWidths => {
  const openList = opensLists ? OPEN_LIST : 0
  // The first column grows whatever it holds, unless it is a picture.
  const columns = [
    ...(lead
      ? [
          {
            least: leadLeast(lead, width) + beside,
            need: lead.need + beside,
            grows: lead.kind !== 'image',
          },
        ]
      : []),
    ...others.map(({ kind, least, need }) => ({
      least,
      need,
      grows: kind === 'words' || kind === 'list',
    })),
  ]
  const total =
    columns.reduce((sum, { least }) => sum + least, 0) +
    status +
    openList +
    OPEN
  let spare = Math.max(0, width - total)

  // First the words that would be cut short.
  const short = columns.map(({ least, need, grows }) =>
    grows ? Math.max(0, need - least) : 0,
  )
  const shortAll = short.reduce((sum, each) => sum + each, 0)
  const met = Math.min(1, shortAll > 0 ? spare / shortAll : 1)
  spare -= Math.floor(shortAll * met)

  // Then the addresses, where all of them fit whole.
  const addresses = others.filter(({ kind }) => kind === 'address')
  const extra = addresses.reduce(
    (sum, { least }) => sum + WHOLE_ADDRESS - least,
    0,
  )
  const whole = addresses.length > 0 && met === 1 && spare >= extra
  if (whole) spare -= extra

  // Then all the words alike.
  const growing = columns.filter(({ grows }) => grows).length
  const share = growing > 0 ? Math.floor(spare / growing) : 0
  const widths = columns.map(
    ({ least, grows }, index) =>
      least + Math.floor(short[index] * met) + (grows ? share : 0),
  )
  const leadWidth = lead ? widths[0] : 0
  return {
    lead: leadWidth,
    status,
    others: others.map(({ kind }, index) =>
      kind === 'address' && whole
        ? WHOLE_ADDRESS
        : widths[index + (lead ? 1 : 0)],
    ),
    openList,
    open: OPEN,
    total,
    whole,
    wholeLead: lead?.kind === 'address' && leadWidth - beside >= WHOLE_ADDRESS,
  }
}
