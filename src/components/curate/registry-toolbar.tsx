import React, {
  useCallback,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import styled, { css } from 'styled-components'
import type { ListLayout } from 'hooks/use-stored-layout'
import Switch from 'components/ui/Switch'
import { quietButton } from 'components/ui/kit-styles'
import { useMediaQuery } from 'pages/guide/hooks'
import {
  SearchField,
  SegmentedControl,
  SelectMenu,
  StatusDot,
  type SegmentOption,
  type SelectMenuOption,
  type StatusTone,
} from './primitives'
import { CurateIcon } from './icons'
import { NETWORK_OPTIONS, networkSummary } from './registry-shared-network'

/*
 * Registry toolbar, on one line on desktop: search (with the shown/total
 * count at its end), the status menu (and the Network menu), "Export CSV",
 * the sensitive-content switch (the app's lit Switch), and sort and layout
 * as sliding segmented controls; on two lines (three on a tablet with long
 * choices) wherever one line cannot hold every control whole (linesNeeded).
 * Which layouts the track offers is the page's to say (`layoutOptions`): the
 * registry pages dropped Rows.
 *
 * Round 6 ("display it more elegantly in a dropdown menu, starting from
 * 'All'"): the status filters were a row of multi-select chips on a line of
 * their own. They are one SelectMenu, "Status · All", one choice at a time,
 * each status led by its dot and followed by its count; under a hairline,
 * "Previously disputed", every entry that has been to court whatever its
 * status now, a way into the list's history rather than a status of its
 * own, led by a multicolour LED and carrying no count (round 7). Seven choices with their counts read better in a menu than in a rail
 * that scrolled on phones, and combining statuses was rarely what anyone
 * wanted.
 *
 * On a list whose entries are rich addresses, a Network menu follows the
 * status menu (registry-shared-network.ts). It takes several networks at
 * once, so its rows carry checkboxes rather than the status menu's check.
 *
 * "Export CSV" sits next to the filters it follows, after the status and
 * network menus, a hairline pill as they are (Fortunato, 14 Dec: out of the
 * list header, "next to the filters", the search narrower to make room).
 * It saves every entry the filters and the search match, on every page
 * (use-registry-export.tsx).
 */

const integer = new Intl.NumberFormat('en-US')

/** Phones and the narrowest tablets: lines in the page's order (Bar). */
const NARROW = '(max-width: 720px)'
/** Wider: one line, or two or three where fewer cannot hold every control whole. */
const WIDE = '(min-width: 721px)'

/** The space between two controls on a line, wide. */
const GAP = 10
/* The search's width, wide: never under 220px (but while an open menu
   holds the bar's lines); on one line at most 360px, the other controls
   taking their full width first. */
const SEARCH_MIN = 220
const SEARCH_MAX = 360

/** How many lines the toolbar takes, wide. */
type Lines = 1 | 2 | 3

/*
 * The fewest lines that hold every control whole: each at its own width (a
 * menu that more lines cut short counted at its full width), the search at
 * SEARCH_MIN, the gaps between them and the space before the switch at its
 * least (it gives way first). One line holds them all; two hold the search,
 * the filters and the export on the first; three put the search on a line
 * of its own. It measures the same however many lines the bar has, so it
 * never flips back and forth. Undefined until the bar is laid out. In
 * layout pixels: an entrance animation's transform changes nothing.
 */
const linesNeeded = (bar: HTMLElement): Lines | undefined => {
  const width = bar.offsetWidth
  if (!width) return undefined
  const scale = bar.getBoundingClientRect().width / width || 1
  const items = [...bar.children] as HTMLElement[]
  const widths = items.map((item) => {
    const part = item.dataset.toolbar
    if (part === 'search') return SEARCH_MIN
    if (part === 'gap') return 0
    const value = item.querySelector<HTMLElement>('[data-part="value"]')
    const cut = value ? Math.max(0, value.scrollWidth - value.clientWidth) : 0
    return item.getBoundingClientRect().width / scale + cut
  })
  const line = (from: number, to: number) =>
    widths.slice(from, to).reduce((sum, w) => sum + w, 0) +
    (to - from - 1) * GAP
  // The bar's width is rounded to a pixel: one to spare.
  const room = width - 1
  if (line(0, items.length) <= room) return 1
  const gap = items.findIndex((item) => item.dataset.toolbar === 'gap')
  return line(0, gap) <= room ? 2 : 3
}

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

/*
 * The export, the switch, the sort and the layout keep their own width
 * everywhere; only the search and the status and network menus (menuSlot)
 * give way.
 */
const ExportSlot = styled.div``

/* At its least (220px), the count can leave its name too little room: the
   name then ends in an ellipsis, as the menus' values would, not mid-word. */
const Search = styled(SearchField)`
  min-width: 0;
  height: 40px;

  input {
    text-overflow: ellipsis;
  }
`

const Count = styled.span`
  flex: 0 0 auto;
  color: var(--color-muted);
  font-size: 12px;
  line-height: 16px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
`

/*
 * A menu is never wider than its line: on a line too short for its value
 * (Bar), the value ends in an ellipsis rather than running past the edge.
 */
const menuSlot = css`
  min-width: 0;
  max-width: 100%;
`

const StatusSlot = styled.div`
  ${menuSlot}
`

const NetworkSlot = styled.div`
  ${menuSlot}
`

/* The sensitive-content switch: the app's lit Switch, named by its label. */
const SwitchField = styled.label`
  display: inline-flex;
  align-items: center;
  gap: 9px;
  min-height: 32px;
  padding: 0 4px;
  color: var(--color-muted);
  font-size: var(--fs-small);
  line-height: var(--lh-small);
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
  user-select: none;
  transition: color var(--motion);

  &:hover {
    color: var(--color-text);
  }
`

/* The sort's and the layout's place. */
const Slot = styled.div``

/*
 * Wide, on one line: the space between the filters (and the export) and the
 * switch, 20px and whatever the search leaves at 360px. On more lines, and
 * on a phone (where a second one ends the sort's line), a line break.
 */
const Spacer = styled.span`
  display: none;
`

/*
 * A flex row whose controls keep the page's order, which is the order Tab
 * follows, so it wraps into lines that read in that order.
 *
 * Phones and the narrowest tablets: the search on a line of its own; the
 * status and network menus side by side where both fit whole, the network
 * menu on a line of its own where they do not; the sort and the layout; the
 * switch, and "Export CSV" at that line's end. The export keeps that place
 * on every list, so a Network menu that arrives with the list's columns
 * never takes its place (or the focus): it joins the status menu, or takes
 * a line of its own and moves the lines under it down.
 *
 * Wider, on as few lines as hold every control whole (linesNeeded), so
 * nothing there is cut short or squeezed:
 *
 * One line, every control at its own width; the search grows from 220px to
 * 360px, then the space before the switch takes the rest; in a tight fit
 * that space narrows first, from 40px to its two 10px gaps.
 *
 * Two lines, the search, the filters and the export, the search filling its
 * line; under them the switch at the start and the sort and the layout at
 * the end.
 *
 * Three lines (a tablet with long choices, under about 960px), the search
 * on a line of its own, then the filters and the export, then the switch,
 * the sort and the layout.
 *
 * Anywhere, a menu's value ends in an ellipsis only on a line too short to
 * hold it whole (wide, beside the other menu and the export; on a phone,
 * alone); the export never shrinks.
 */
const Bar = styled.div<{ $lines: Lines }>`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  margin: 20px 0 16px;

  @media ${NARROW} {
    gap: 0 8px;

    > ${Search} {
      flex: 1 0 100%;
    }

    > ${StatusSlot}, > ${NetworkSlot} {
      flex: 0 1 auto;
      margin-top: 10px;
    }

    > ${Spacer} {
      display: block;
      flex: 0 0 100%;
      height: 0;
    }

    > ${Slot} {
      margin-top: 10px;
    }

    > ${Slot}[data-toolbar='sort'] {
      margin-right: auto;
    }

    > ${SwitchField} {
      margin: 10px auto 0 0;
    }

    > ${ExportSlot} {
      margin-top: 10px;
    }
  }

  @media ${WIDE} {
    flex-wrap: nowrap;
    gap: 0 ${GAP}px;

    > ${Search} {
      flex: 1 0 ${SEARCH_MIN}px;
      max-width: ${SEARCH_MAX}px;
    }

    > ${StatusSlot},
      > ${NetworkSlot},
      > ${ExportSlot},
      > ${SwitchField},
      > ${Slot} {
      flex: none;
    }

    > ${Spacer} {
      display: block;
      flex: 0 1 20px;
      min-width: 0;
      margin-right: auto;
    }
  }

  ${({ $lines }) =>
    $lines > 1 &&
    css`
      @media ${WIDE} {
        flex-wrap: wrap;

        > ${Search} {
          max-width: none;
        }

        /* Their full width first, then the search takes the rest. */
        > ${StatusSlot}, > ${NetworkSlot} {
          flex: 1000 1 0px;
          max-width: max-content;
        }

        /* A line of its own, with no height: the break. */
        > ${Spacer} {
          flex: 0 0 100%;
          height: 0;
          margin: 0;
        }

        > ${SwitchField} {
          margin: 12px auto 0 0;
        }

        > ${Slot} {
          margin-top: 12px;
        }
      }
    `}

  /* A menu open holds the bar's lines (measure): on one line or two, a pick
     that would want another takes its room from the search (under 220px
     for that while), not from a menu's value; the bar settles when the
     menu closes. */
  ${({ $lines }) =>
    $lines < 3 &&
    css`
      @media ${WIDE} {
        &:has([aria-expanded='true']) > ${Search} {
          flex-basis: 0;
        }
      }
    `}

  ${({ $lines }) =>
    $lines === 3 &&
    css`
      @media ${WIDE} {
        > ${Search} {
          flex-basis: 100%;
        }

        > ${StatusSlot}, > ${NetworkSlot}, > ${ExportSlot} {
          margin-top: 12px;
        }
      }
    `}

  /* Phones: the layout switch keeps its icons only (names stay readable to
     assistive tech). */
  @media (max-width: 520px) {
    [aria-label='Layout'] button {
      gap: 0;
      padding: 0 11px;
      font-size: 0;
    }
  }

  /* The smallest phones: the export shares the switch's line only as its
     icon, a 38px circle (its name stays readable to assistive tech). */
  @media (max-width: 359px) {
    ${ExportButton} {
      gap: 0;
      padding: 0 11px;
      font-size: 0;
    }
  }
`

/* A status dot in the menu, with room for its halo. */
const ChipDot = styled(StatusDot)`
  margin: 0 2px 0 1px;
`

/*
 * "Previously disputed" has no single status, so its dot is every status
 * at once (round 7: "a multicolor led"): a conic of the four status hues
 * with a white core, haloed like a status dot. It carries no count.
 */
const MultiLed = styled.span`
  display: inline-block;
  flex: 0 0 auto;
  width: 8px;
  height: 8px;
  margin: 0 2px 0 1px;
  border-radius: var(--radius-pill);
  background:
    radial-gradient(circle, rgba(255, 255, 255, 0.85) 0 18%, transparent 46%),
    conic-gradient(
      var(--status-registered),
      var(--status-window),
      var(--status-contested),
      var(--status-off),
      var(--status-registered)
    );
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-text) 14%, transparent);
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

/** One choice in the status menu. */
export interface FilterChip {
  key: string
  label: string
  tone?: StatusTone
  checked: boolean
  /** Its count, shown at the option's right end once known. */
  count?: number
  /** "1,000+" style: the count is a lower bound. */
  countCapped?: boolean
  /** A muted line under the label. */
  hint?: string
  /** Starts a new group under a hairline. */
  divider?: boolean
  /** Led by the multicolour LED (a choice across every status). */
  led?: boolean
}

/**
 * After a page change, the list's top (its toolbar) back in view: the pager
 * at the foot of a long list would otherwise leave the reader at the bottom
 * of the new rows. Only when the toolbar is out of view under the app bar
 * (html's scroll-padding-top, which scrollIntoView keeps clear too); instant
 * under reduced motion.
 */
export const scrollToToolbar = (toolbar: HTMLElement | null) => {
  if (!toolbar) return
  const clearance =
    Number.parseFloat(
      getComputedStyle(document.documentElement).scrollPaddingTop,
    ) || 0
  if (toolbar.getBoundingClientRect().top >= clearance) return
  const reduced = window.matchMedia?.(
    '(prefers-reduced-motion: reduce)',
  ).matches
  toolbar.scrollIntoView({
    behavior: reduced ? 'auto' : 'smooth',
    block: 'start',
  })
}

export function RegistryToolbar<L extends ListLayout>({
  search,
  onSearch,
  placeholder,
  chips,
  onStatusChange,
  sort,
  onSortChange,
  layout,
  onLayoutChange,
  layoutOptions,
  nsfwFilter,
  onNsfwChange,
  shown,
  total,
  totalCapped,
  networks,
  onNetworkToggle,
  onExport,
  exporting = false,
  exportPending = false,
}: {
  search: string
  onSearch: (value: string) => void
  placeholder: string
  /** The status menu's choices after "All", in order. */
  chips: FilterChip[]
  /** A choice from the status menu: a chip's key, or "all". */
  onStatusChange: (key: string) => void
  sort: 'newest' | 'oldest'
  onSortChange: (sort: 'newest' | 'oldest') => void
  layout: L
  onLayoutChange: (layout: L) => void
  /** The layouts this page offers, in the order the track shows them. */
  layoutOptions: SegmentOption<L>[]
  nsfwFilter: boolean
  onNsfwChange: (checked: boolean) => void
  /** Entries shown; undefined while the list or its counts load. */
  shown?: number
  /** Entries the filters cover; undefined while unknown. */
  total?: number
  /** The total is a lower bound (a capped read): it reads "1,000+". */
  totalCapped?: boolean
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
  const nsfwLabelId = useId()
  // One choice at a time: the first checked key (an old link may carry
  // several), or All.
  const status = chips.find((chip) => chip.checked)?.key ?? 'all'
  const statusOptions: SelectMenuOption<string>[] = [
    { value: 'all', label: 'All' },
    ...chips.map((chip) => ({
      value: chip.key,
      label: chip.label,
      hint: chip.hint,
      divider: chip.divider,
      icon: chip.led ? (
        <MultiLed aria-hidden />
      ) : chip.tone ? (
        <ChipDot $tone={chip.tone} aria-hidden />
      ) : undefined,
      count:
        chip.count !== undefined && Number.isFinite(chip.count)
          ? `${integer.format(chip.count)}${chip.countCapped ? '+' : ''}`
          : undefined,
    })),
  ]
  // Nothing is counted until both figures are known: a loading list never
  // reads (or announces) "0 of 0".
  const counted = shown !== undefined && total !== undefined
  // The page's order is what Tab follows, so it is the order of the lines.
  // Wide, on any number of lines, the switch sits between the filters (and
  // the export) and the sort, as drawn. Narrow, it starts the last line,
  // after the sort and the layout, or Tab would drop to it and climb back;
  // the export ends that line, so it comes last.
  const narrow = useMediaQuery(NARROW)
  const withNetworks = !!networks && !!onNetworkToggle
  const withExport = !!onExport
  // Three lines until measured: that layout never runs past the edge.
  const barRef = useRef<HTMLDivElement>(null)
  const [lines, setLines] = useState<Lines>(3)
  // The bar's width when it last counted its lines.
  const countedWidth = useRef(0)
  const measure = useCallback(() => {
    const bar = barRef.current
    if (!bar) return
    // While one of its menus is open the bar keeps its lines, unless its
    // own width changes: a pick that would want another line takes its room
    // from the search instead (Bar), so the open menu stays on its line and
    // the list under the bar stays where it is. It settles once the menu
    // closes.
    if (
      bar.querySelector('[aria-expanded="true"]') &&
      bar.offsetWidth === countedWidth.current
    )
      return
    const needed = linesNeeded(bar)
    if (needed === undefined) return
    countedWidth.current = bar.offsetWidth
    setLines(needed)
  }, [])
  // After every render, before the paint: a choice changes a menu's width.
  useLayoutEffect(() => {
    if (!narrow) measure()
  })
  // A resize, a zoom, a font that arrives after the first paint; a menu
  // that closes.
  useLayoutEffect(() => {
    const bar = barRef.current
    if (narrow || !bar) return
    const resizes = new ResizeObserver(measure)
    resizes.observe(bar)
    for (const item of [...bar.children]) resizes.observe(item)
    const menus = new MutationObserver(measure)
    menus.observe(bar, { subtree: true, attributeFilter: ['aria-expanded'] })
    return () => {
      resizes.disconnect()
      menus.disconnect()
    }
  }, [narrow, withNetworks, withExport, measure])
  const networkOptions: SelectMenuOption<string>[] = [
    { value: 'all', label: 'All networks' },
    ...NETWORK_OPTIONS.map((option, index) => ({
      value: option.key,
      label: option.name,
      divider: index === 0,
    })),
  ]
  const sensitive = (
    <SwitchField>
      <Switch
        size="small"
        checked={nsfwFilter}
        onChange={(checked) => onNsfwChange(checked)}
        aria-labelledby={nsfwLabelId}
      />
      <span id={nsfwLabelId}>Hide sensitive content</span>
    </SwitchField>
  )
  const exportControl = withExport && (
    <ExportSlot>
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
    </ExportSlot>
  )
  return (
    <Bar
      ref={barRef}
      role="region"
      aria-label="Filters"
      $lines={lines}
      // How many lines the controls take, wide (a phone's follow its own
      // order).
      data-lines={narrow ? undefined : lines}
    >
      <Search data-toolbar="search">
        <CurateIcon name="search" size={16} />
        <input
          aria-label={placeholder}
          placeholder={placeholder}
          value={search}
          onChange={(event) => onSearch(event.currentTarget.value)}
        />
        <Count
          aria-live="polite"
          title={counted ? 'Shown of total' : undefined}
        >
          {counted &&
            `${integer.format(shown)} of ${integer.format(total)}${
              totalCapped ? '+' : ''
            }`}
        </Count>
      </Search>
      <StatusSlot>
        <SelectMenu<string>
          label="Status"
          value={status}
          options={statusOptions}
          onChange={onStatusChange}
          menuWidth={300}
        />
      </StatusSlot>
      {withNetworks && (
        <NetworkSlot>
          <SelectMenu<string>
            label="Network"
            value={networkMenuValue(networks)}
            placeholder={networkSummary(networks)}
            renderValue={() => networkSummary(networks)}
            options={networkOptions}
            checkedValues={networks.length === 0 ? ['all'] : networks}
            onChange={onNetworkToggle}
            menuWidth={260}
          />
        </NetworkSlot>
      )}
      {!narrow && exportControl}
      <Spacer data-toolbar="gap" aria-hidden />
      {!narrow && sensitive}
      <Slot data-toolbar="sort">
        <SegmentedControl<'newest' | 'oldest'>
          ariaLabel="Sort"
          value={sort}
          onChange={onSortChange}
          options={[
            { value: 'newest', label: 'Newest' },
            { value: 'oldest', label: 'Oldest' },
          ]}
        />
      </Slot>
      <Slot>
        <SegmentedControl<L>
          ariaLabel="Layout"
          value={layout}
          onChange={onLayoutChange}
          options={layoutOptions}
        />
      </Slot>
      {narrow && <Spacer aria-hidden />}
      {narrow && sensitive}
      {narrow && exportControl}
    </Bar>
  )
}

export default RegistryToolbar
