import { describe, expect, it, vi } from 'vitest'
import {
  EXPORT_MAX_PAGES,
  EXPORT_PAGE,
  EXPORT_WAVE,
  STAKE_EXPORT_QUERY,
  STANDARD_EXPORT_QUERY,
  buildCsv,
  csvCell,
  csvFileName,
  exportColumns,
  fieldText,
  fillMissingFields,
  isoTime,
  rowMatches,
  stakeExportStatus,
  stakeRow,
  standardExportStatus,
  standardExportScope,
  standardRow,
  walkStake,
  walkStandard,
  type ExportRow,
} from './registry-export'

const BOM = String.fromCharCode(0xfeff)

const row = (
  itemID: string,
  fields: ExportRow['fields'],
  extra: Partial<ExportRow> = {},
): ExportRow => ({
  itemID,
  status: 'Registered',
  rawStatus: 'Registered',
  fields,
  ...extra,
})

describe('statuses', () => {
  it('names a Standard entry in the singular of the list filter words', () => {
    expect(standardExportStatus('Registered', false)).toBe('Registered')
    expect(standardExportStatus('Absent', false)).toBe('Rejected or removed')
    expect(standardExportStatus('RegistrationRequested', false)).toBe(
      'Submitted',
    )
    expect(standardExportStatus('RegistrationRequested', true)).toBe(
      'Challenged submission',
    )
    expect(standardExportStatus('ClearingRequested', false)).toBe(
      'Removal requested',
    )
    expect(standardExportStatus('ClearingRequested', true)).toBe(
      'Challenged removal',
    )
  })

  it('names a Stake entry in the Stake list words', () => {
    expect(stakeExportStatus('Submitted')).toBe('Listed')
    expect(stakeExportStatus('Reincluded')).toBe('Listed')
    expect(stakeExportStatus('Disputed')).toBe('Disputed')
    expect(stakeExportStatus('Absent')).toBe('Off the list')
  })
})

describe('cells', () => {
  it('quotes commas, quotes and line breaks', () => {
    expect(csvCell('plain')).toBe('plain')
    expect(csvCell('a,b')).toBe('"a,b"')
    expect(csvCell('say "hi"')).toBe('"say ""hi"""')
    expect(csvCell('two\nlines')).toBe('"two\nlines"')
  })

  it('never lets a spreadsheet read a value as a formula', () => {
    expect(csvCell('=HYPERLINK("http://x")')).toBe(
      `"'=HYPERLINK(""http://x"")"`,
    )
    expect(csvCell('+1')).toBe("'+1")
    expect(csvCell('-2')).toBe("'-2")
    expect(csvCell('@SUM(A1)')).toBe("'@SUM(A1)")
    expect(csvCell('\tx')).toBe("'\tx")
    expect(csvCell('\nx')).toBe(`"'\nx"`)
  })

  it('turns IPFS images and files into links, and leaves other text', () => {
    expect(fieldText('/ipfs/QmLogo/logo.png', 'image')).toMatch(
      /\/ipfs\/QmLogo\/logo\.png$/,
    )
    expect(fieldText('/ipfs/QmLogo/logo.png', 'image')).not.toBe(
      '/ipfs/QmLogo/logo.png',
    )
    expect(fieldText('https://example.org/a.pdf', 'file')).toBe(
      'https://example.org/a.pdf',
    )
    expect(fieldText('/ipfs/Qm/x', 'text')).toBe('/ipfs/Qm/x')
    expect(fieldText(null)).toBe('')
    expect(fieldText(true)).toBe('true')
    expect(fieldText(12)).toBe('12')
  })

  it('writes times in UTC, and nothing for a missing one', () => {
    expect(isoTime(1_765_548_300)).toBe('2025-12-12T14:05:00Z')
    expect(isoTime(undefined)).toBe('')
    expect(isoTime(0)).toBe('')
  })
})

describe('the file', () => {
  it('takes the list fields in its order, each once', () => {
    expect(
      exportColumns(
        [{ label: 'Name' }, { label: 'Address' }, { label: 'Name' }, {}],
        [],
      ),
    ).toEqual([{ label: 'Name' }, { label: 'Address' }])
  })

  it('falls back on the first entry fields when the list has none', () => {
    expect(
      exportColumns(undefined, [
        row('0x1', []),
        row('0x2', [{ label: 'Name', value: 'A' }]),
      ]).map((column) => column.label),
    ).toEqual(['Name'])
  })

  it('writes a header, one line per entry, and a byte order mark', () => {
    const csv = buildCsv({
      kind: 'standard',
      columns: [
        { label: 'Name', type: 'text' },
        { label: 'Logo', type: 'image' },
      ],
      rows: [
        row(
          '0xabc',
          [
            { label: 'Logo', value: '' },
            { label: 'Name', value: 'Tether, USD' },
          ],
          { status: 'Submitted', time: 1_765_548_300 },
        ),
      ],
      entryUrl: (itemID) => `https://curate.example/tcr/100/0xlist/${itemID}`,
    })
    expect(csv.startsWith(BOM)).toBe(true)
    expect(csv.slice(1).split('\r\n')).toEqual([
      'Name,Logo,Status,Last request,Entry ID,Entry page',
      '"Tether, USD",,Submitted,2025-12-12T14:05:00Z,0xabc,https://curate.example/tcr/100/0xlist/0xabc',
      '',
    ])
  })

  it('names a Stake list time column as its entry page does', () => {
    const csv = buildCsv({
      kind: 'permanent',
      columns: [{ label: 'Name' }],
      rows: [],
      entryUrl: () => '',
    })
    expect(csv).toContain(
      'Name,Status,Submitted or reincluded,Entry ID,Entry page',
    )
  })

  it('names the file after the list and the day', () => {
    // The local day: late on the 12th is the 12th wherever it is saved.
    const day = new Date(2026, 11, 12, 23, 30)
    expect(csvFileName('Kleros Tokens', day)).toBe(
      'kleros-tokens-2026-12-12.csv',
    )
    expect(csvFileName('Café / Tags: v2!', day)).toBe(
      'cafe-tags-v2-2026-12-12.csv',
    )
    expect(csvFileName(undefined, day)).toBe('list-2026-12-12.csv')
    expect(csvFileName('***', day)).toBe('list-2026-12-12.csv')
  })
})

describe('search in the browser', () => {
  const tether = row('0xItem', [
    { label: 'Name', value: 'Tether' },
    { label: 'Symbol', value: 'USDT' },
  ])

  it('matches the ID, the indexer status and the values, as the page does', () => {
    expect(rowMatches(tether, 'usdt', 'standard')).toBe(true)
    expect(rowMatches(tether, '0xitem', 'standard')).toBe(true)
    expect(rowMatches(tether, 'registered', 'standard')).toBe(true)
    expect(rowMatches(tether, 'symbol', 'standard')).toBe(false)
    expect(rowMatches(tether, '  ', 'standard')).toBe(true)
  })

  it('also matches field names on a Stake list, as its page does', () => {
    expect(rowMatches(tether, 'symbol', 'permanent')).toBe(true)
    expect(rowMatches(tether, 'symbol usdt', 'permanent')).toBe(true)
  })
})

const standardPage = (start: number, length: number) => ({
  litems: Array.from({ length }, (_, index) => ({
    itemID: `0x${(start + index).toString(16)}`,
    status: 'Registered',
    disputed: false,
    latestRequestSubmissionTime: '1700000000',
    props: [{ label: 'Name', value: `Entry ${start + index}` }],
  })),
})

describe('reading a Standard list', () => {
  it('asks every page its counters allow at once, in the page order', async () => {
    const read = vi.fn(async (_document: unknown, variables: any) => {
      const offset = variables.offset as number
      return standardPage(offset, offset < 2000 ? EXPORT_PAGE : 500)
    })
    const where = { registry_id: { _eq: '0xlist' } }
    const walk = await walkStandard({
      read,
      where,
      oldestFirst: true,
      expected: 2500,
    })
    expect(read).toHaveBeenCalledTimes(3)
    expect(read.mock.calls.map(([, variables]) => variables.offset)).toEqual([
      0, 1000, 2000,
    ])
    expect(read.mock.calls[0][0]).toBe(STANDARD_EXPORT_QUERY)
    expect(read.mock.calls[0][1]).toMatchObject({
      limit: EXPORT_PAGE,
      where,
      order_by: [{ latestRequestSubmissionTime: 'asc' }, { itemID: 'asc' }],
    })
    expect(walk.rows).toHaveLength(2500)
    expect(walk.capped).toBe(false)
    expect(walk.rows[0]).toMatchObject({
      itemID: '0x0',
      status: 'Registered',
      time: 1_700_000_000,
    })
  })

  it('reads on past its counters, a wave at a time, when the list grew', async () => {
    const read = vi.fn(async (_document: unknown, variables: any) => {
      const offset = variables.offset as number
      return standardPage(
        offset,
        offset < 2000 ? 1000 : offset === 2000 ? 3 : 0,
      )
    })
    const walk = await walkStandard({
      read,
      where: {},
      oldestFirst: false,
      expected: 1500,
    })
    // Two pages, then a wave of six from the third: one request each.
    expect(read.mock.calls.map(([, variables]) => variables.offset)).toEqual([
      0, 1000, 2000, 3000, 4000, 5000, 6000, 7000,
    ])
    expect(walk.rows).toHaveLength(2003)
  })

  it('starts with one page where it knows no size', async () => {
    const read = vi.fn(async () => standardPage(0, 12))
    const walk = await walkStandard({ read, where: {}, oldestFirst: false })
    expect(read).toHaveBeenCalledTimes(1)
    expect(walk.rows).toHaveLength(12)
  })

  it('asks a wave of at most six pages at once', async () => {
    const read = vi.fn(async (_document: unknown, variables: any) =>
      standardPage(
        variables.offset,
        variables.offset < 7000 ? 1000 : variables.offset === 7000 ? 10 : 0,
      ),
    )
    const walk = await walkStandard({
      read,
      where: {},
      oldestFirst: false,
      expected: 7010,
    })
    expect(EXPORT_WAVE).toBe(6)
    expect(read).toHaveBeenCalledTimes(12)
    expect(walk.rows).toHaveLength(7010)
  })

  it('keeps an entry read twice once', async () => {
    const read = vi.fn(async (_document: unknown, variables: any) =>
      variables.offset === 0
        ? standardPage(0, EXPORT_PAGE)
        : standardPage(999, 2),
    )
    const walk = await walkStandard({ read, where: {}, oldestFirst: false })
    expect(walk.rows).toHaveLength(1001)
  })

  it('asks a failed page once more', async () => {
    let failed = false
    const read = vi.fn(async () => {
      if (!failed) {
        failed = true
        throw new Error('timeout')
      }
      return standardPage(0, 5)
    })
    const walk = await walkStandard({ read, where: {}, oldestFirst: false })
    expect(read).toHaveBeenCalledTimes(2)
    expect(walk.rows).toHaveLength(5)
  })

  it('writes nothing when a later page fails twice', async () => {
    const read = vi.fn(async (_document: unknown, variables: any) => {
      if (variables.offset === 1000) throw new Error('down')
      return standardPage(variables.offset, EXPORT_PAGE)
    })
    await expect(
      walkStandard({ read, where: {}, oldestFirst: false, expected: 3000 }),
    ).rejects.toThrow('down')
  })

  it('stops at its cap and says so', async () => {
    const read = vi.fn(async (_document: unknown, variables: any) =>
      standardPage(variables.offset, EXPORT_PAGE),
    )
    const walk = await walkStandard({
      read,
      where: {},
      oldestFirst: false,
      expected: 10 ** 9,
    })
    expect(read).toHaveBeenCalledTimes(EXPORT_MAX_PAGES)
    expect(walk.capped).toBe(true)
  })

  it('fails when a read fails, rather than writing part of the list', async () => {
    const read = vi.fn(async () => {
      throw new Error('429')
    })
    await expect(
      walkStandard({ read, where: {}, oldestFirst: false, expected: 10 }),
    ).rejects.toThrow('429')
  })

  it('reads the entry rows the file needs', () => {
    expect(
      standardRow({
        itemID: '0x1',
        status: 'ClearingRequested',
        disputed: true,
        latestRequestSubmissionTime: null,
        props: null,
      }),
    ).toEqual({
      itemID: '0x1',
      status: 'Challenged removal',
      rawStatus: 'ClearingRequested',
      fields: [],
      time: undefined,
    })
  })
})

describe('reading a Stake list', () => {
  it('reads a page at a time until one is not full', async () => {
    const read = vi.fn(async (_document: unknown, variables: any) => ({
      items: Array.from(
        { length: variables.skip === 0 ? EXPORT_PAGE : 2 },
        (_, index) => ({
          itemID: `0x${variables.skip + index}`,
          status: 'Submitted',
          includedAt: '1700000000',
          metadata: { props: [{ label: 'Name', value: 'A' }] },
        }),
      ),
    }))
    const where = { registry: '0xlist' }
    const walk = await walkStake({ read, where, oldestFirst: false })
    expect(read).toHaveBeenCalledTimes(2)
    expect(read.mock.calls[0][0]).toBe(STAKE_EXPORT_QUERY)
    expect(read.mock.calls[1][1]).toMatchObject({
      skip: EXPORT_PAGE,
      first: EXPORT_PAGE,
      orderDirection: 'desc',
      where,
    })
    expect(walk.rows).toHaveLength(1002)
    expect(walk.rows[0]).toMatchObject({
      status: 'Listed',
      time: 1_700_000_000,
    })
  })

  it('dates an entry by its last submission or reinclusion, as it sorts', () => {
    expect(
      stakeRow({
        itemID: '0x1',
        status: 'Reincluded',
        includedAt: '1700000500',
        data: '/ipfs/QmItem/item.json',
      }),
    ).toMatchObject({ time: 1_700_000_500, data: '/ipfs/QmItem/item.json' })
  })

  it('reads an entry with no metadata as one with no fields', () => {
    expect(
      stakeRow({ itemID: '0x1', status: 'Absent', metadata: null }),
    ).toMatchObject({ status: 'Off the list', fields: [] })
  })
})

describe('entries the indexer kept no fields for', () => {
  const bare = (itemID: string, data?: string) => row(itemID, [], { data })

  it('fills them from their own files, in the file column order', async () => {
    const readFile = vi.fn(async () => ({
      columns: [
        { label: 'Name', type: 'text' },
        { label: 'Logo', type: 'image' },
      ],
      values: { Name: 'From IPFS', Logo: '/ipfs/QmLogo' },
    }))
    const rows = await fillMissingFields(
      [
        row('0x1', [{ label: 'Name', value: 'Kept' }]),
        bare('0x2', '/ipfs/QmA'),
      ],
      readFile,
    )
    expect(readFile).toHaveBeenCalledTimes(1)
    expect(readFile).toHaveBeenCalledWith('/ipfs/QmA')
    expect(rows[0].fields).toEqual([{ label: 'Name', value: 'Kept' }])
    expect(rows[1].fields).toEqual([
      { label: 'Name', type: 'text', value: 'From IPFS' },
      { label: 'Logo', type: 'image', value: '/ipfs/QmLogo' },
    ])
  })

  it('leaves an entry empty when its file cannot be read', async () => {
    const readFile = vi.fn(async (uri: string) => {
      if (uri === '/ipfs/QmGone') throw new Error('404')
      return null
    })
    const rows = await fillMissingFields(
      [bare('0x1', '/ipfs/QmGone'), bare('0x2', '/ipfs/QmNull'), bare('0x3')],
      readFile,
    )
    expect(readFile).toHaveBeenCalledTimes(2)
    expect(rows.map((found) => found.fields)).toEqual([[], [], []])
  })

  it('reads at most its limit, a few at a time', async () => {
    let running = 0
    let most = 0
    const readFile = vi.fn(async () => {
      running += 1
      most = Math.max(most, running)
      await new Promise((resolve) => setTimeout(resolve, 1))
      running -= 1
      return { columns: [{ label: 'Name' }], values: { Name: 'x' } }
    })
    const rows = Array.from({ length: 12 }, (_, index) =>
      bare(`0x${index}`, `/ipfs/Qm${index}`),
    )
    await fillMissingFields(rows, readFile, { limit: 10, concurrency: 3 })
    expect(readFile).toHaveBeenCalledTimes(10)
    expect(most).toBeLessThanOrEqual(3)
  })
})

describe("the Standard page's search, for the export", () => {
  const where = { registry_id: { _eq: '0xlist' } }

  it('searches a long list whole on the indexer, as the page does', () => {
    expect(
      standardExportScope({
        where,
        search: ' 50%_off ',
        listTotal: 7346,
        filteredCount: 7003,
        pageSize: 40,
      }),
    ).toEqual({
      where: { ...where, keywords: { _ilike: '%50\\%\\_off%' } },
    })
  })

  it('filters a one-page list in the browser, over every entry read', () => {
    expect(
      standardExportScope({
        where,
        search: 'usdt',
        listTotal: 30,
        filteredCount: 12,
        pageSize: 40,
      }),
    ).toEqual({ where, term: 'usdt', expected: 12 })
  })

  it('filters a single character in the browser, as the page does', () => {
    expect(
      standardExportScope({
        where,
        search: 'u',
        listTotal: 7346,
        pageSize: 40,
      }),
    ).toEqual({ where, term: 'u', expected: 7346 })
  })

  it('sizes the read from the filters, else from the whole list', () => {
    expect(
      standardExportScope({
        where,
        search: '',
        listTotal: 7346,
        filteredCount: 46,
        pageSize: 40,
      }),
    ).toEqual({ where, term: undefined, expected: 46 })
    expect(
      standardExportScope({ where, search: '', listTotal: 7346, pageSize: 40 }),
    ).toEqual({ where, term: undefined, expected: 7346 })
  })
})
