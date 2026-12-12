import React from 'react'
import { act, render, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useRegistryExport, type ExportRequest } from './use-registry-export'

/*
 * The export end to end, the indexer and the toast mocked: what is asked,
 * what the file holds, and what the toast says.
 */

const { request, toast } = vi.hoisted(() => {
  const toastFn = Object.assign(
    vi.fn((_content: unknown, _options?: unknown) => 'toast-id'),
    { update: vi.fn(), isActive: vi.fn(() => true) },
  )
  return { request: vi.fn(), toast: toastFn }
})

vi.mock('utils/indexer-request', () => ({ request }))
vi.mock('react-toastify', () => ({ toast }))
vi.mock('config/tcr-addresses', () => ({
  subgraphUrl: { 100: 'https://envio.example' },
  subgraphUrlPermanent: { 100: 'https://stake.example' },
}))

const BOM = String.fromCharCode(0xfeff)

let saved: Blob[] = []

/** A saved file's text, its byte-order mark kept (jsdom has no Blob.text). */
const text = (blob: Blob) =>
  new Promise<string>((resolve) => {
    const reader = new FileReader()
    reader.addEventListener('load', () =>
      resolve(
        new TextDecoder('utf-8', { ignoreBOM: true }).decode(
          reader.result as ArrayBuffer,
        ),
      ),
    )
    reader.readAsArrayBuffer(blob)
  })
let names: string[] = []

beforeEach(() => {
  saved = []
  names = []
  request.mockReset()
  toast.mockClear()
  toast.update.mockClear()
  toast.isActive.mockReset()
  toast.isActive.mockReturnValue(true)
  URL.createObjectURL = vi.fn((blob: Blob) => {
    saved.push(blob)
    return 'blob:csv'
  })
  URL.revokeObjectURL = vi.fn()
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    names.push(this.download)
  })
})

afterEach(() => {
  vi.restoreAllMocks()
})

const asked: ExportRequest = {
  kind: 'standard',
  chainId: 100,
  registry: '0xLIST',
  title: 'Kleros Tokens',
  columns: [{ label: 'Name', type: 'text' }],
  where: { registry_id: { _eq: '0xlist' } },
  oldestFirst: false,
  expected: 2,
}

const entries = [
  {
    itemID: '0x1',
    status: 'Registered',
    disputed: false,
    latestRequestSubmissionTime: '1700000000',
    props: [{ label: 'Name', value: 'Tether' }],
  },
  {
    itemID: '0x2',
    status: 'Absent',
    disputed: false,
    latestRequestSubmissionTime: '1700000001',
    props: [{ label: 'Name', value: 'Dai' }],
  },
]

const lastUpdate = () =>
  toast.update.mock.calls[toast.update.mock.calls.length - 1][1] as {
    type: string
    render: React.ReactNode
  }

/** What a toast's message reads. */
const said = (node: React.ReactNode) => {
  if (typeof node === 'string') return node
  const { container, unmount } = render(<p>{node}</p>)
  const words = [...container.querySelectorAll('p > span, p > span > span')]
    .map((el) =>
      [...el.childNodes]
        .filter((n) => n.nodeType === 3)
        .map((n) => n.textContent)
        .join(''),
    )
    .join(' | ')
  unmount()
  return words
}

/** The saved file's name, as the browser was asked to save it. */
const localDay = () => {
  const now = new Date()
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-')
}

describe('useRegistryExport', () => {
  it('saves every entry the filters hold and says how many', async () => {
    request.mockResolvedValue({ litems: entries })
    const { result } = renderHook(() => useRegistryExport())
    await act(() => result.current.exportList(asked))

    expect(request).toHaveBeenCalledTimes(1)
    // A long walk reads in the indexer's background lane.
    expect(request.mock.calls[0][0]).toMatchObject({
      url: 'https://envio.example',
      lane: 'background',
      variables: { where: asked.where },
    })
    expect(toast.mock.calls[0][0]).toBe('Exporting Kleros Tokens…')
    expect(names).toEqual([`kleros-tokens-${localDay()}.csv`])
    const lines = (await text(saved[0])).split('\r\n')
    expect(lines[0]).toBe(`${BOM}Name,Status,Last request,Entry ID,Entry page`)
    expect(lines[1]).toMatch(
      /^Tether,Registered,2023-11-14T22:13:20Z,0x1,https?:\/\/[^,]+\/tcr\/100\/0xlist\/0x1$/,
    )
    expect(lines[2]).toMatch(/^Dai,Rejected or removed,/)
    expect(lastUpdate().type).toBe('success')
    expect(said(lastUpdate().render)).toBe(
      `Exported 2 entries. | kleros-tokens-${localDay()}.csv`,
    )
    expect(result.current.exporting).toBe(false)
  })

  it('filters in the browser with a search the page applies there', async () => {
    request.mockResolvedValue({ litems: entries })
    const { result } = renderHook(() => useRegistryExport())
    await act(() => result.current.exportList({ ...asked, term: 'dai' }))

    const lines = (await text(saved[0])).trim().split('\r\n')
    expect(lines).toHaveLength(2)
    expect(lines[1]).toMatch(/^Dai,/)
    expect(said(lastUpdate().render)).toMatch(/^Exported 1 entry\. \| /)
  })

  it('reads a Stake list from its own subgraph', async () => {
    request.mockResolvedValue({
      items: [
        {
          itemID: '0x9',
          status: 'Submitted',
          includedAt: '1700000000',
          metadata: { props: [{ label: 'Name', value: 'Skill' }] },
        },
      ],
    })
    const { result } = renderHook(() => useRegistryExport())
    await act(() => result.current.exportList({ ...asked, kind: 'permanent' }))
    expect(request.mock.calls[0][0]).toMatchObject({
      url: 'https://stake.example',
    })
    const lines = (await text(saved[0])).split('\r\n')
    expect(lines[0]).toContain(
      'Name,Status,Submitted or reincluded,Entry ID,Entry page',
    )
    expect(lines[1]).toMatch(/^Skill,Listed,2023-11-14T22:13:20Z,/)
  })

  it('saves no empty file', async () => {
    request.mockResolvedValue({ litems: [] })
    const { result } = renderHook(() => useRegistryExport())
    await act(() => result.current.exportList(asked))
    expect(saved).toHaveLength(0)
    expect(lastUpdate()).toMatchObject({
      type: 'info',
      render: 'No entry to export with these filters.',
    })
  })

  it('says the export failed, and saves nothing, when a read fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    request.mockRejectedValue(new Error('429'))
    const { result } = renderHook(() => useRegistryExport())
    await act(() => result.current.exportList(asked))
    expect(saved).toHaveLength(0)
    expect(lastUpdate()).toMatchObject({
      type: 'error',
      render: 'The export could not finish. Try again in a moment.',
    })
    expect(result.current.exporting).toBe(false)
  })

  it('reads an entry the indexer kept no fields for from its own file', async () => {
    const fetchFile = vi.fn(async (_url: string, _init?: RequestInit) => ({
      ok: true,
      json: async () => ({
        columns: [{ label: 'Name', type: 'text' }],
        values: { Name: 'Read from IPFS' },
      }),
    }))
    vi.stubGlobal('fetch', fetchFile)
    request.mockResolvedValue({
      litems: [
        {
          itemID: '0x3',
          status: 'Registered',
          disputed: false,
          latestRequestSubmissionTime: '1700000000',
          data: '/ipfs/QmItem/item.json',
          props: [],
        },
      ],
    })
    const { result } = renderHook(() => useRegistryExport())
    // The search in the browser sees the file's values too.
    await act(() => result.current.exportList({ ...asked, term: 'ipfs' }))
    vi.unstubAllGlobals()

    expect(fetchFile).toHaveBeenCalledTimes(1)
    expect(String(fetchFile.mock.calls[0][0])).toMatch(
      /\/ipfs\/QmItem\/item\.json$/,
    )
    const lines = (await text(saved[0])).split('\r\n')
    expect(lines[1]).toMatch(/^Read from IPFS,Registered,/)
  })

  it('says how it ended in a new toast if its own was closed', async () => {
    request.mockResolvedValue({ litems: entries })
    toast.isActive.mockReturnValue(false)
    const { result } = renderHook(() => useRegistryExport())
    await act(() => result.current.exportList(asked))

    expect(toast.update).not.toHaveBeenCalled()
    expect(toast).toHaveBeenCalledTimes(2)
    const [message, options] = toast.mock.calls[1] as [
      React.ReactNode,
      { type: string },
    ]
    expect(options.type).toBe('success')
    expect(said(message)).toMatch(/^Exported 2 entries\. \| /)
  })

  it('runs one export at a time', async () => {
    let finish: (value: unknown) => void = () => undefined
    request.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve
        }),
    )
    const { result } = renderHook(() => useRegistryExport())
    let first: Promise<void> = Promise.resolve()
    act(() => {
      first = result.current.exportList(asked)
    })
    expect(result.current.exporting).toBe(true)
    await act(() => result.current.exportList(asked))
    expect(request).toHaveBeenCalledTimes(1)
    await act(async () => {
      finish({ litems: entries })
      await first
    })
    expect(result.current.exporting).toBe(false)
  })
})
