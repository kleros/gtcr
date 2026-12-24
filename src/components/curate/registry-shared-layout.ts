import useStoredLayout, { LAYOUT_OPTIONS } from 'hooks/use-stored-layout'
import { useMediaQuery } from 'pages/guide/hooks'

/*
 * The layouts a list's page offers: a table, or cards. On a phone the table
 * is one row per entry (entry-list.tsx), so it is called Rows there.
 */
const PHONE_OPTIONS = LAYOUT_OPTIONS.map((option) =>
  option.value === 'table' ? { ...option, label: 'Rows' } : option,
)

/**
 * A list's layout, the visitor's remembered choice or the table, and the
 * choices to offer.
 */
export const useRegistryLayout = (key: string) => {
  const narrow = useMediaQuery('(max-width: 720px)')
  const [layout, setLayout] = useStoredLayout(key, 'table')
  return {
    layout,
    setLayout,
    layoutOptions: narrow ? PHONE_OPTIONS : LAYOUT_OPTIONS,
  }
}
