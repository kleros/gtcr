import React, { useId, useState } from 'react'
import styled from 'styled-components'
import type { ListLayout } from 'hooks/use-stored-layout'
import Popover from 'components/ui/Popover'
import Switch from 'components/ui/Switch'
import { quietButton } from 'components/ui/kit-styles'
import NetworkLogo from 'components/network-logo'
import { useMediaQuery } from 'pages/guide/hooks'
import {
  SegmentedControl,
  SelectMenu,
  VisuallyHidden,
  type SegmentOption,
  type SelectMenuOption,
} from './primitives'
import { CurateIcon } from './icons'
import { TOOLBAR_NARROW, Toolbar, ToolbarEnd, ToolbarSearch } from './toolbar'
import { NETWORK_OPTIONS, networkSummary } from './registry-shared-network'

/*
 * What narrows and orders a list, under its views (view-tabs.tsx): the
 * search, the networks, the export of what they leave, then the order and
 * how it is shown: table or cards, and the cover over sensitive entries.
 * Where the row has no room for those two they wait in Display.
 *
 * On a phone the search has a line of its own, and Display also holds the
 * export. The order in the page is the order on screen at every width, so
 * Tab never jumps back.
 *
 * On a list whose entries are rich addresses there is a Network menu
 * (registry-shared-network.ts), several at once. Where a view holds both
 * submissions and removals, a menu splits the two.
 */

const integer = new Intl.NumberFormat('en-US')

const NARROW = TOOLBAR_NARROW
/** Room for the layout and the sensitive cover in the row itself. */
const ROOMY = '(min-width: 1240px)'

/*
 * "Export CSV": the hairline pill the status and network menus are (the
 * quiet SelectMenu trigger, the secondary button's look), 38px tall as they
 * are, its glyph muted as their labels are.
 */
const ExportButton = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 38px;
  padding: 0 14px 0 12px;
  border-radius: var(--radius-pill);
  ${quietButton}
  font-family: var(--font-sans);
  font-size: var(--fs-small);
  line-height: 16px;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
  transition:
    background-color var(--motion),
    border-color var(--motion),
    color var(--motion);

  svg {
    flex: 0 0 auto;
    color: var(--color-muted);
  }

  &:hover:not([aria-disabled='true']) {
    border-color: color-mix(in srgb, var(--color-text) 26%, transparent);
    background: var(--color-raised);
  }

  /* Busy or waiting for the list, not disabled: a disabled button would
     drop keyboard focus. */
  &[aria-disabled='true'] {
    color: var(--color-muted);
    cursor: progress;
  }
`

/*
 * Both labels share one cell, the one not shown hidden, so the pill keeps
 * its width when "Export CSV" turns to "Exporting…" and nothing beside it
 * moves.
 */
const ExportLabel = styled.span`
  display: inline-grid;

  > span {
    grid-area: 1 / 1;
  }

  > [aria-hidden='true'] {
    visibility: hidden;
  }
`

const DisplayButton = styled(ExportButton)`
  &[aria-expanded='true'] {
    border-color: color-mix(in srgb, var(--color-text) 26%, transparent);
    background: var(--color-raised);
  }

  @media ${NARROW} {
    justify-content: center;
    width: 38px;
    padding: 0;
  }
`

/* The switch in the row: its label, then the switch, as in Display. */
const Sensitive = styled.label`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 38px;
  color: var(--color-muted);
  font-size: var(--fs-small);
  line-height: 18px;
  white-space: nowrap;
  cursor: pointer;

  &:hover {
    color: var(--color-text);
  }
`

const Options = styled.div`
  display: flex;
  flex-direction: column;
  gap: 14px;
  width: min(272px, calc(100vw - 72px));
  padding: 2px 0;
`

const Option = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 4px 12px;
  color: var(--color-text);
  font-size: var(--fs-small);
  line-height: var(--lh-small);
  font-weight: 500;

  > label {
    display: contents;
    cursor: pointer;
  }

  > p {
    flex: 1 0 100%;
    margin: 0;
    color: var(--color-muted);
    font-size: 12px;
    line-height: 17px;
    font-weight: 400;
  }

  ${ExportButton} {
    flex: 1 0 100%;
    justify-content: center;
  }
`

/**
 * The Network menu's value: "all", the one network chosen, or none of its
 * options when several are (the trigger then reads "3 networks").
 */
const networkMenuValue = (networks: string[]): string => {
  if (networks.length === 0) return 'all'
  if (networks.length === 1) return networks[0]
  return ''
}

const NETWORK_MENU: SelectMenuOption<string>[] = [
  { value: 'all', label: 'All networks' },
  ...NETWORK_OPTIONS.map((option, index) => ({
    value: option.key,
    label: option.name,
    icon: <NetworkLogo network={option.key} size={18} />,
    divider: index === 0,
  })),
]

/** The two kinds of request a view can hold, told apart. */
export interface RequestSplit {
  value: 'all' | 'submissions' | 'removals'
  submissions?: number
  removals?: number
  onChange: (value: 'all' | 'submissions' | 'removals') => void
}

export type ListSort = 'newest' | 'oldest'

const count = (value?: number) =>
  value === undefined ? undefined : integer.format(value)

export function RegistryToolbar<L extends ListLayout>({
  search,
  onSearch,
  placeholder,
  found,
  foundCapped = false,
  total,
  requests,
  sort,
  onSortChange,
  oldestLabel = 'Oldest',
  layout,
  onLayoutChange,
  layoutOptions,
  nsfwFilter,
  onNsfwChange,
  sensitiveHint,
  networks,
  onNetworkToggle,
  onExport,
  exporting = false,
  exportPending = false,
}: {
  search: string
  onSearch: (value: string) => void
  placeholder: string
  /** How many entries the search found; none while it runs. */
  found?: number
  /** There may be more than were found: "100+". */
  foundCapped?: boolean
  /** How many entries it looked through, where that is known. */
  total?: number
  /** Splits a view into submissions and removals; none where it has one. */
  requests?: RequestSplit
  sort: ListSort
  onSortChange: (sort: ListSort) => void
  /** What oldest first means here: "Closing soonest" among open requests. */
  oldestLabel?: string
  layout: L
  onLayoutChange: (layout: L) => void
  /** The layouts this page offers, in the order the track shows them. */
  layoutOptions: SegmentOption<L>[]
  nsfwFilter: boolean
  onNsfwChange: (checked: boolean) => void
  /** Which entries the cover is for. */
  sensitiveHint: string
  /**
   * The chosen networks (CAIP-2 keys), on a list whose entries have one;
   * undefined hides the Network menu.
   */
  networks?: string[]
  /** A network toggled in the menu, or 'all' to clear them. */
  onNetworkToggle?: (key: string) => void
  /**
   * "Export CSV" after the filters: every entry they and the search match,
   * as a file (components/curate/use-registry-export.tsx). None: no export.
   */
  onExport?: () => void
  /** An export is running: the export waits, and says so. */
  exporting?: boolean
  /**
   * The list's name and columns are still loading: the export shows,
   * muted, and waits, so it is not added under the reader's eyes when they
   * arrive and no file is saved without them.
   */
  exportPending?: boolean
}) {
  const id = useId()
  const narrow = useMediaQuery(NARROW)
  const roomy = useMediaQuery(ROOMY)
  const [displayOpen, setDisplayOpen] = useState(false)
  const sorts: { value: ListSort; label: string }[] = [
    { value: 'newest', label: 'Newest' },
    { value: 'oldest', label: oldestLabel },
  ]
  const exportControl = onExport && (
    <ExportButton
      type="button"
      // A press while it runs, or before the list is in, does nothing
      // (the export runs once, with the list's name and columns).
      onClick={exporting || exportPending ? undefined : onExport}
      aria-disabled={exporting || exportPending}
      aria-busy={exporting}
    >
      <CurateIcon name="download" size={14} />
      <ExportLabel>
        <span aria-hidden={!exporting}>Exporting…</span>
        <span aria-hidden={exporting}>Export CSV</span>
      </ExportLabel>
    </ExportButton>
  )

  return (
    <Toolbar role="region" aria-label="Filters">
      <ToolbarSearch
        value={search}
        onChange={onSearch}
        placeholder={placeholder}
        found={found}
        foundCapped={foundCapped}
        total={total}
      />
      {requests && (
        <SelectMenu<RequestSplit['value']>
          label="Requests"
          value={requests.value}
          options={[
            { value: 'all', label: 'All' },
            {
              value: 'submissions',
              label: 'Submissions',
              count: count(requests.submissions),
            },
            {
              value: 'removals',
              label: 'Removals',
              count: count(requests.removals),
            },
          ]}
          onChange={requests.onChange}
        />
      )}
      {networks && onNetworkToggle && (
        <SelectMenu<string>
          label="Network"
          value={networkMenuValue(networks)}
          placeholder={networkSummary(networks)}
          renderValue={() => networkSummary(networks)}
          options={NETWORK_MENU}
          checkedValues={networks.length === 0 ? ['all'] : networks}
          onChange={onNetworkToggle}
          menuWidth={260}
        />
      )}
      {!narrow && exportControl}
      {narrow && (
        <SelectMenu<ListSort>
          label="Order"
          hideLabel
          value={sort}
          options={sorts}
          onChange={onSortChange}
          menuWidth={180}
        />
      )}
      <ToolbarEnd>
        {roomy && (
          <Sensitive title={sensitiveHint}>
            Hide sensitive
            <Switch
              size="small"
              checked={nsfwFilter}
              onChange={(checked) => onNsfwChange(checked)}
              aria-label="Hide sensitive content"
            />
          </Sensitive>
        )}
        {!narrow && (
          <SegmentedControl<ListSort>
            ariaLabel="Order"
            value={sort}
            onChange={onSortChange}
            options={sorts}
          />
        )}
        {roomy ? (
          <SegmentedControl<L>
            ariaLabel="Layout"
            value={layout}
            onChange={onLayoutChange}
            options={layoutOptions.map((option) => ({
              ...option,
              hideLabel: true,
            }))}
          />
        ) : (
          <Popover
            trigger="click"
            placement="bottomRight"
            visible={displayOpen}
            onVisibleChange={setDisplayOpen}
            content={
              <Options
                id={`${id}-display`}
                role="group"
                aria-label="Display"
                onBlur={(event) => {
                  const { currentTarget, relatedTarget } = event
                  // Tab past its last control closes it; a press inside, which
                  // may focus nothing, does not.
                  if (
                    relatedTarget instanceof Node &&
                    !currentTarget.contains(relatedTarget)
                  )
                    setDisplayOpen(false)
                }}
              >
                <Option>
                  <span aria-hidden>Layout</span>
                  <SegmentedControl<L>
                    ariaLabel="Layout"
                    size="sm"
                    value={layout}
                    onChange={onLayoutChange}
                    options={layoutOptions}
                  />
                </Option>
                <Option>
                  <label htmlFor={`${id}-sensitive`}>
                    <span>Hide sensitive content</span>
                    <Switch
                      id={`${id}-sensitive`}
                      size="small"
                      checked={nsfwFilter}
                      onChange={(checked) => onNsfwChange(checked)}
                      aria-describedby={`${id}-sensitive-hint`}
                    />
                  </label>
                  <p id={`${id}-sensitive-hint`}>{sensitiveHint}</p>
                </Option>
                {narrow && exportControl && <Option>{exportControl}</Option>}
              </Options>
            }
          >
            <DisplayButton
              type="button"
              aria-expanded={displayOpen}
              aria-controls={displayOpen ? `${id}-display` : undefined}
            >
              <CurateIcon name="display" size={15} />
              {narrow ? <VisuallyHidden>Display</VisuallyHidden> : 'Display'}
            </DisplayButton>
          </Popover>
        )}
      </ToolbarEnd>
    </Toolbar>
  )
}

export default RegistryToolbar
