import React, { useCallback, useRef, useState } from 'react'
import styled from 'styled-components'
import { toast } from 'react-toastify'
import { subgraphUrl, subgraphUrlPermanent } from 'config/tcr-addresses'
import { request } from 'utils/indexer-request'
import { parseIpfs } from 'utils/ipfs-parse'
import { sanitizeItemFile } from 'utils/item-file-guard'
import { OPTIONS } from 'utils/wrap-with-toast'
import {
  buildCsv,
  csvFileName,
  fillMissingFields,
  rowMatches,
  walkStake,
  walkStandard,
  type ExportColumn,
  type ExportKind,
  type ItemFileFields,
} from './registry-export'

/*
 * The list toolbar's "Export CSV" (registry-export.ts says what the file
 * holds). The app's toast says the list being read, then how many entries
 * the file holds with its name under that; the file is saved through the
 * browser's download. One export at a time per page.
 */

export interface ExportRequest {
  kind: ExportKind
  chainId: number
  /** The list's address. */
  registry: string
  title?: string
  /** The list's fields, from its metadata; the entries' own if unread. */
  columns?: ExportColumn[]
  /** The page's own filter: statuses, networks, previously disputed. */
  where: Record<string, unknown>
  oldestFirst: boolean
  /** A search the page applies in the browser, applied to every entry. */
  term?: string
  /** The most entries the filters can hold (Standard): sizes the reads. */
  expected?: number
}

/** An entry's own file is given this long, as the list page's reads are. */
const FILE_TIMEOUT_MS = 8000

/** An entry's own file from IPFS, in the shape the list page reads. */
const readItemFile = async (uri: string): Promise<ItemFileFields | null> => {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), FILE_TIMEOUT_MS)
  try {
    const response = await fetch(parseIpfs(uri), { signal: controller.signal })
    if (!response.ok) return null
    return sanitizeItemFile(await response.json())
  } finally {
    window.clearTimeout(timer)
  }
}

const integer = new Intl.NumberFormat('en-US')

/* The toast lays its content out in a row: one block keeps the lines. */
const Message = styled.span`
  display: block;
  min-width: 0;
`

/** The file's name, on its own line under what was exported. */
const FileName = styled.span`
  display: block;
  color: var(--color-muted);
  font-family: var(--font-mono);
  font-size: var(--fs-meta);
  line-height: var(--lh-meta);
  overflow-wrap: anywhere;
`

/** "Exported 7,346 entries." and the file's name under it. */
export const exportedMessage = (
  count: number,
  filename: string,
  capped: boolean,
) => {
  const entries = `${integer.format(count)} ${count === 1 ? 'entry' : 'entries'}`
  return (
    <Message>
      {capped ? `Exported the first ${entries}.` : `Exported ${entries}.`}
      <FileName>{filename}</FileName>
    </Message>
  )
}

const save = (filename: string, text: string) => {
  const url = URL.createObjectURL(
    new Blob([text], { type: 'text/csv;charset=utf-8' }),
  )
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Writes the outcome into the export's toast, or a new one if it closed. */
const report = (
  id: ReturnType<typeof toast>,
  type: 'success' | 'error' | 'info',
  render: React.ReactNode,
) => {
  const settled = {
    ...OPTIONS,
    type,
    isLoading: false,
    // An error stays until it is read, as the app's other errors do.
    autoClose: type === 'error' ? (false as const) : OPTIONS.autoClose,
    closeOnClick: true,
  }
  if (toast.isActive(id)) toast.update(id, { ...settled, render })
  else toast(render, settled)
}

export const useRegistryExport = () => {
  const [exporting, setExporting] = useState(false)
  const running = useRef(false)

  const exportList = useCallback(async (asked: ExportRequest) => {
    if (running.current) return
    running.current = true
    setExporting(true)
    const name = asked.title?.trim() || 'this list'
    const id = toast(`Exporting ${name}…`, {
      ...OPTIONS,
      type: 'info',
      isLoading: true,
      autoClose: false,
      closeOnClick: false,
    })
    try {
      const url = (
        asked.kind === 'permanent' ? subgraphUrlPermanent : subgraphUrl
      )[asked.chainId]
      if (!url) throw new Error(`No indexer for chain ${asked.chainId}`)
      // A long walk: the background lane, so the page's own reads never
      // wait in its requests (utils/indexer-request.ts).
      const read = (
        document: Parameters<typeof request>[1],
        variables: Record<string, unknown>,
      ) => request({ url, document, variables, lane: 'background' })
      const walk =
        asked.kind === 'permanent'
          ? await walkStake({
              read,
              where: asked.where,
              oldestFirst: asked.oldestFirst,
            })
          : await walkStandard({
              read,
              where: asked.where,
              oldestFirst: asked.oldestFirst,
              expected: asked.expected,
            })
      // Entries the indexer kept no fields for are read from their own
      // files, as the page reads them, before any search in the browser.
      const complete = await fillMissingFields(walk.rows, readItemFile)
      const rows = asked.term
        ? complete.filter((row) =>
            rowMatches(row, asked.term ?? '', asked.kind),
          )
        : complete
      if (rows.length === 0) {
        report(id, 'info', 'No entry to export with these filters.')
        return
      }
      const registry = asked.registry.toLowerCase()
      const origin = window.location.origin
      const csv = buildCsv({
        kind: asked.kind,
        columns: asked.columns,
        rows,
        entryUrl: (itemID) =>
          `${origin}/tcr/${asked.chainId}/${registry}/${itemID}`,
      })
      const filename = csvFileName(asked.title, new Date())
      save(filename, csv)
      report(id, 'success', exportedMessage(rows.length, filename, walk.capped))
    } catch (err) {
      console.error('Export failed:', err)
      report(id, 'error', 'The export could not finish. Try again in a moment.')
    } finally {
      running.current = false
      setExporting(false)
    }
  }, [])

  return { exporting, exportList }
}
