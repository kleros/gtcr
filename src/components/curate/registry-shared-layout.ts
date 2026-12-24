import { useEffect } from 'react'
import useStoredLayout, {
  LAYOUT_OPTIONS,
  type ListLayout,
} from 'hooks/use-stored-layout'
import { useMediaQuery } from 'pages/guide/hooks'
import type { SegmentOption } from './primitives'

/*
 * The layouts a list's page offers: a table, or cards. On a phone the table
 * is one row per entry (entry-list.tsx), so it is called Rows there. Browse
 * and the address page narrow the same hook their own way, to cards and
 * rows (pages/browse/layout.ts, pages/address/view.ts).
 */

export type RegistryLayout = Exclude<ListLayout, 'rows'>

const OFFERED: RegistryLayout[] = ['table', 'cards']

const OPTIONS: SegmentOption<RegistryLayout>[] = OFFERED.flatMap((value) => {
  const option = LAYOUT_OPTIONS.find((candidate) => candidate.value === value)
  return option ? [{ ...option, value }] : []
})

const PHONE_OPTIONS = OPTIONS.map((option) =>
  option.value === 'table' ? { ...option, label: 'Rows' } : option,
)

/**
 * A list's layout, the visitor's remembered choice or the table, and the
 * choices to offer. A remembered choice of the dropped Rows layout reads as
 * the table and is rewritten to it once: these keys are the list pages' own
 * ('entries', 'registry-entries'), so nothing else reads them.
 */
export const useRegistryLayout = (key: string) => {
  const narrow = useMediaQuery('(max-width: 720px)')
  const [stored, setLayout] = useStoredLayout(key, 'table')
  useEffect(() => {
    if (stored === 'rows') setLayout('table')
  }, [stored, setLayout])
  return {
    layout: stored === 'rows' ? 'table' : stored,
    setLayout: setLayout as (layout: RegistryLayout) => void,
    layoutOptions: narrow ? PHONE_OPTIONS : OPTIONS,
  }
}
