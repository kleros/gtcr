import { gql, type RequestDocument } from 'graphql-request'
import { parseIpfs } from 'utils/ipfs-parse'

/*
 * A list's entries as a CSV file (the Scout review's export, option A): the
 * header's "Export CSV" writes every entry the toolbar's filters and search
 * match, on every page of it: the same statuses, networks,
 * previously-disputed choice, sort and search. One logic for every list,
 * Standard and Stake: the columns are the list's own fields, in its order,
 * then the entry's status, the time its list sorts by, its ID and its page.
 * Nothing here knows a particular list.
 *
 * Standard lists are read from Envio in pages of 1,000, six at a time, each
 * six one request (Kleros Tokens, ~7,300 entries, is two), in the indexer's
 * background lane so the page's own reads never wait behind them. Stake
 * lists are read from their subgraph a page at a time (it takes no
 * batches). A page that fails is asked once more; a walk that still fails
 * writes no file.
 */

/** Entries per read: the most the indexers answer at once. */
export const EXPORT_PAGE = 1000
/** Reads in one walk, at most: a list of 200,000 entries. */
export const EXPORT_MAX_PAGES = 200
/** Standard pages asked at once: one request, as the dashboard's walks. */
export const EXPORT_WAVE = 6

export interface ExportColumn {
  label?: string
  type?: string
}

export interface ExportField {
  label?: string
  value?: unknown
  type?: string
}

/** One entry, read for the file. */
export interface ExportRow {
  itemID: string
  /** The entry's status, in the list's own filter words. */
  status: string
  /** The indexer's status, as the page's search matches it. */
  rawStatus: string
  fields: ExportField[]
  /** Unix seconds: the time the list sorts by, if known. */
  time?: number
  /** The entry's own file (IPFS), read when the indexer kept no fields. */
  data?: string
}

export type ExportKind = 'standard' | 'permanent'

/**
 * The time column: the time each kind's list sorts by, named as the entry
 * page names it (a Stake entry's last submission or reinclusion).
 */
export const TIME_COLUMN: Record<ExportKind, string> = {
  standard: 'Last request',
  permanent: 'Submitted or reincluded',
}

/* ------------------------------------------------------------------ */
/* Statuses                                                            */
/* ------------------------------------------------------------------ */

/** A Standard entry's status, in the singular of the list's filter words. */
export const standardExportStatus = (
  status: string,
  disputed: boolean | null | undefined,
): string => {
  if (status === 'Registered') return 'Registered'
  if (status === 'Absent') return 'Rejected or removed'
  if (status === 'RegistrationRequested')
    return disputed ? 'Challenged submission' : 'Submitted'
  if (status === 'ClearingRequested')
    return disputed ? 'Challenged removal' : 'Removal requested'
  return status
}

/** A Stake entry's status, in the Stake list's filter words. */
export const stakeExportStatus = (status: string): string => {
  if (status === 'Disputed') return 'Disputed'
  if (status === 'Absent') return 'Off the list'
  if (status === 'Submitted' || status === 'Reincluded') return 'Listed'
  return status
}

/* ------------------------------------------------------------------ */
/* Cells and the file                                                  */
/* ------------------------------------------------------------------ */

const FILE_TYPES = new Set(['image', 'file'])

/** An IPFS path as a link anyone can open; any other value as it is. */
const fileLink = (value: string): string =>
  /^(\/?ipfs\/|ipfs:\/\/)/.test(value) ? parseIpfs(value) : value

/** A field's value as the text of its cell. */
export const fieldText = (value: unknown, type?: string): string => {
  if (value === null || value === undefined) return ''
  if (typeof value === 'string')
    return type && FILE_TYPES.has(type) && value ? fileLink(value) : value
  if (typeof value === 'number' || typeof value === 'boolean')
    return String(value)
  try {
    return JSON.stringify(value)
  } catch {
    return ''
  }
}

/*
 * Values are anyone's submissions: a cell a spreadsheet would read as a
 * formula (=, +, -, @, or a tab or line break first) is kept as text with a
 * leading apostrophe (OWASP's CSV injection advice).
 */
const FORMULA_START = /^[=+\-@\t\r\n]/

/** One cell, quoted where it must be and never a formula. */
export const csvCell = (text: string): string => {
  const safe = FORMULA_START.test(text) ? `'${text}` : text
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

/** "2026-12-12T14:05:00Z", or nothing for a time that is not one. */
export const isoTime = (seconds?: number): string => {
  if (seconds === undefined || !Number.isFinite(seconds) || seconds <= 0)
    return ''
  return new Date(seconds * 1000).toISOString().replace(/\.\d{3}Z$/, 'Z')
}

/**
 * The file's columns: the list's fields in its order (or, where its
 * metadata could not be read, the first entry's), each label once.
 */
export const exportColumns = (
  columns: ExportColumn[] | undefined,
  rows: ExportRow[],
): ExportColumn[] => {
  const source =
    columns && columns.length > 0
      ? columns
      : (rows.find((row) => row.fields.length > 0)?.fields ?? [])
  const seen = new Set<string>()
  return source.filter((column) => {
    const label = column.label ?? ''
    if (!label || seen.has(label)) return false
    seen.add(label)
    return true
  })
}

/** A byte-order mark: Excel reads a CSV as UTF-8 only with it. */
const BOM = String.fromCharCode(0xfeff)

/** The whole file: a byte-order mark, then the rows, CRLF-ended. */
export const buildCsv = ({
  kind,
  columns,
  rows,
  entryUrl,
}: {
  kind: ExportKind
  columns: ExportColumn[] | undefined
  rows: ExportRow[]
  entryUrl: (itemID: string) => string
}): string => {
  const fields = exportColumns(columns, rows)
  const header = [
    ...fields.map((column) => column.label ?? ''),
    'Status',
    TIME_COLUMN[kind],
    'Entry ID',
    'Entry page',
  ]
  const lines = rows.map((row) => {
    const byLabel = new Map(
      row.fields.map((field) => [field.label ?? '', field]),
    )
    return [
      ...fields.map((column) => {
        const field = byLabel.get(column.label ?? '')
        return fieldText(field?.value, column.type ?? field?.type)
      }),
      row.status,
      isoTime(row.time),
      row.itemID,
      entryUrl(row.itemID),
    ]
  })
  return `${BOM}${[header, ...lines]
    .map((cells) => cells.map(csvCell).join(','))
    .join('\r\n')}\r\n`
}

/**
 * "kleros-tokens-2026-12-12.csv": the list's name and the day where the
 * file is saved (the times inside are UTC, and say so).
 */
export const csvFileName = (title: string | undefined, now: Date): string => {
  const slug = (title ?? '')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/, '')
  const day = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-')
  return `${slug || 'list'}-${day}.csv`
}

/* ------------------------------------------------------------------ */
/* Search                                                              */
/* ------------------------------------------------------------------ */

/*
 * A search the page applies in the browser (a Standard list of one page, a
 * Stake list's page) is applied to every entry read, with the page's own
 * match: the ID, the status and the values (a Stake list also matches the
 * field names).
 */
export const rowMatches = (
  row: ExportRow,
  rawTerm: string,
  kind: ExportKind,
): boolean => {
  const term = rawTerm.trim().toLowerCase()
  if (!term) return true
  const values = row.fields.map((field) =>
    kind === 'permanent'
      ? `${field.label ?? ''} ${fieldText(field.value)}`
      : fieldText(field.value),
  )
  return [row.itemID, row.rawStatus, ...values]
    .join(' ')
    .toLowerCase()
    .includes(term)
}

/* ------------------------------------------------------------------ */
/* Reads                                                               */
/* ------------------------------------------------------------------ */

export const STANDARD_EXPORT_QUERY = gql`
  query standardExportQuery(
    $offset: Int!
    $limit: Int!
    $order_by: [LItem_order_by!]
    $where: LItem_bool_exp
  ) {
    litems: LItem(
      offset: $offset
      limit: $limit
      order_by: $order_by
      where: $where
    ) {
      itemID
      status
      disputed
      latestRequestSubmissionTime
      data
      props {
        label
        value
        type: itemType
      }
    }
  }
`

export const STAKE_EXPORT_QUERY = gql`
  query permanentExportQuery(
    $skip: Int!
    $first: Int!
    $orderDirection: OrderDirection
    $where: Item_filter
  ) {
    items(
      skip: $skip
      first: $first
      orderBy: includedAt
      orderDirection: $orderDirection
      where: $where
    ) {
      itemID
      status
      includedAt
      data
      metadata {
        props {
          label
          value
          type
        }
      }
    }
  }
`

interface RawStandardRow {
  itemID: string
  status: string
  disputed?: boolean | null
  latestRequestSubmissionTime?: string | number | null
  data?: string | null
  props?: ExportField[] | null
}

interface RawStakeRow {
  itemID: string
  status: string
  includedAt?: string | number | null
  data?: string | null
  metadata?: { props?: ExportField[] | null } | null
}

export const standardRow = (raw: RawStandardRow): ExportRow => ({
  itemID: raw.itemID,
  status: standardExportStatus(raw.status, raw.disputed),
  rawStatus: raw.status,
  fields: raw.props ?? [],
  time: Number(raw.latestRequestSubmissionTime) || undefined,
  data: raw.data ?? undefined,
})

export const stakeRow = (raw: RawStakeRow): ExportRow => ({
  itemID: raw.itemID,
  status: stakeExportStatus(raw.status),
  rawStatus: raw.status,
  fields: raw.metadata?.props ?? [],
  time: Number(raw.includedAt) || undefined,
  data: raw.data ?? undefined,
})

/** One read: the query's document and variables to the kind's indexer. */
export type ExportRead = (
  document: RequestDocument,
  variables: Record<string, unknown>,
) => Promise<unknown>

export interface ExportWalk {
  rows: ExportRow[]
  /** The walk stopped at EXPORT_MAX_PAGES with more to read. */
  capped: boolean
}

/** Rows once each: an entry that moved between two reads is kept once. */
const uniqueRows = (rows: ExportRow[]): ExportRow[] => {
  const seen = new Set<string>()
  return rows.filter((row) => {
    if (seen.has(row.itemID)) return false
    seen.add(row.itemID)
    return true
  })
}

/** One page, asked again once if it fails, as the dashboard's walks do. */
const once = <T>(ask: () => Promise<T>): Promise<T> => ask().catch(() => ask())

/**
 * Every Standard entry under `where`, in the page's order (the ID breaks
 * ties, so no entry falls between two pages), in waves of EXPORT_WAVE
 * pages: each wave goes out as one request. The first wave is sized from
 * `expected`, the most entries the filters can hold, so a small list asks
 * one page; the walk ends at the first page that is not full.
 */
export const walkStandard = async ({
  read,
  where,
  oldestFirst,
  expected,
}: {
  read: ExportRead
  where: Record<string, unknown>
  oldestFirst: boolean
  expected?: number
}): Promise<ExportWalk> => {
  const direction = oldestFirst ? 'asc' : 'desc'
  const page = (index: number) =>
    once(() =>
      read(STANDARD_EXPORT_QUERY, {
        offset: index * EXPORT_PAGE,
        limit: EXPORT_PAGE,
        order_by: [
          { latestRequestSubmissionTime: direction },
          { itemID: 'asc' },
        ],
        where,
      }),
    ).then((data) =>
      ((data as { litems?: RawStandardRow[] | null })?.litems ?? []).map(
        standardRow,
      ),
    )
  const rows: ExportRow[] = []
  let wave = Math.min(
    Math.max(1, Math.ceil((expected ?? 0) / EXPORT_PAGE)),
    EXPORT_WAVE,
  )
  let first = 0
  while (first < EXPORT_MAX_PAGES) {
    const start = first
    const size = Math.min(wave, EXPORT_MAX_PAGES - start)
    const pages = await Promise.all(
      Array.from({ length: size }, (_, index) => page(start + index)),
    )
    pages.forEach((found) => rows.push(...found))
    if (pages.some((found) => found.length < EXPORT_PAGE))
      return { rows: uniqueRows(rows), capped: false }
    first += size
    wave = EXPORT_WAVE
  }
  return { rows: uniqueRows(rows), capped: true }
}

/** Every Stake entry under `where`, in the page's order, a page at a time. */
export const walkStake = async ({
  read,
  where,
  oldestFirst,
}: {
  read: ExportRead
  where: Record<string, unknown>
  oldestFirst: boolean
}): Promise<ExportWalk> => {
  const rows: ExportRow[] = []
  for (let index = 0; index < EXPORT_MAX_PAGES; index += 1) {
    const data = (await once(() =>
      read(STAKE_EXPORT_QUERY, {
        skip: index * EXPORT_PAGE,
        first: EXPORT_PAGE,
        orderDirection: oldestFirst ? 'asc' : 'desc',
        where,
      }),
    )) as { items?: RawStakeRow[] | null }
    const items = data?.items ?? []
    rows.push(...items.map(stakeRow))
    if (items.length < EXPORT_PAGE)
      return { rows: uniqueRows(rows), capped: false }
  }
  return { rows: uniqueRows(rows), capped: true }
}

/* ------------------------------------------------------------------ */
/* Entries the indexer kept no fields for                              */
/* ------------------------------------------------------------------ */

/** An entry's own file: its columns and its values by column label. */
export interface ItemFileFields {
  columns: { label?: string; type?: string }[]
  values: Record<string, unknown>
}

/**
 * The indexer keeps no fields for an entry whose file was not on IPFS when
 * it was indexed; the list page reads that file instead, and so does the
 * export (4 of Kleros Tokens' 7,346 entries in December 2026). At most
 * `limit` files, `concurrency` at a time; one that cannot be read leaves
 * its entry's fields empty.
 */
export const fillMissingFields = async (
  rows: ExportRow[],
  readFile: (uri: string) => Promise<ItemFileFields | null | undefined>,
  {
    limit = 200,
    concurrency = 6,
  }: { limit?: number; concurrency?: number } = {},
): Promise<ExportRow[]> => {
  const missing = rows
    .map((row, index) => ({ row, index }))
    .filter(({ row }) => row.fields.length === 0 && !!row.data)
    .slice(0, limit)
  if (missing.length === 0) return rows
  const filled = [...rows]
  for (let start = 0; start < missing.length; start += concurrency)
    await Promise.all(
      missing.slice(start, start + concurrency).map(async ({ row, index }) => {
        try {
          const file = await readFile(row.data as string)
          if (!file) return
          filled[index] = {
            ...row,
            fields: file.columns.map((column) => ({
              label: column.label,
              type: column.type,
              value: column.label ? file.values[column.label] : undefined,
            })),
          }
        } catch {
          // The entry keeps its empty fields, as the page shows it.
        }
      }),
    )

  return filled
}

/* ------------------------------------------------------------------ */
/* The Standard page's search, for the export                          */
/* ------------------------------------------------------------------ */

/**
 * A term inside an ILIKE pattern, its wildcards taken literally: the list
 * page's search and the export's ask the indexer the same way.
 */
export const likePattern = (term: string) =>
  `%${term.replace(/[\\%_]/g, (char) => `\\${char}`)}%`

/**
 * What a Standard export reads for the page's filters and search. A list
 * longer than a page is searched whole on the indexer's keyword index, as
 * the page searches it (from 2 characters); otherwise the page filters in
 * the browser, and so does the export, over every entry read. `expected`
 * sizes the first wave: the filters' exact count where the page knows it,
 * else the whole list's; a keyword search starts with one page.
 */
export const standardExportScope = ({
  where,
  search,
  listTotal,
  filteredCount,
  pageSize,
}: {
  where: Record<string, unknown>
  search: string
  /** Every entry the list's counters know of. */
  listTotal?: number
  /** The filters' exact count, where the page knows it. */
  filteredCount?: number
  /** Entries on one page of the list. */
  pageSize: number
}): { where: Record<string, unknown>; term?: string; expected?: number } => {
  const term = search.trim()
  const onIndexer =
    term.length >= 2 && (listTotal === undefined || listTotal > pageSize)
  if (onIndexer)
    return { where: { ...where, keywords: { _ilike: likePattern(term) } } }
  return {
    where,
    term: term || undefined,
    expected: filteredCount ?? listTotal,
  }
}
