import React, {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import styled, { css } from 'styled-components'
import { inkPlate, PlatedImg } from 'components/curate/logo-ink'
import { Link, useNavigate } from 'react-router-dom'
import { ItemTypes } from '@kleros/gtcr-encoder'
import { displayableValue } from 'utils/display-value'
import {
  describeEntry,
  isProofLabel,
  linkText,
  type EntryLine,
  type EntryProp,
} from 'utils/entry-name'
import { chainOfId, networkIdOf, shortNetworkName } from 'utils/rich-address'
import { NetworkName } from 'components/network-logo'
import { useMediaQuery } from 'pages/guide/hooks'
import DisplaySelector from 'components/display-selector'
import { parseIpfs } from 'utils/ipfs-parse'
import { toGatewayUrl } from 'utils/image-guard'
import { useCheckedImage } from 'hooks/use-checked-image'
import { ImageNotPreviewedLabel } from 'components/image-not-previewed'
import { isSafeNavigationUrl } from 'utils/url-validation'
import {
  Button,
  EmptyState,
  Grid,
  Label,
  Small,
  StatusDot,
  Surface,
  Table,
  truncateMiddle,
  VisuallyHidden,
} from './primitives'
import { CurateIcon } from './icons'
import { ChromeAddress } from './chrome-address'
import {
  columnWidths,
  isHashText,
  NAME_LINES,
  planColumn,
  statusWidth,
  type ColumnKind,
} from './entry-columns'
import type { V2Field } from './v2'
import { V2FieldDisplay } from './v2'
import { EntryStatus, statusDetail, type EntryStatusView } from './entry-status'
import type { ListLayout } from 'hooks/use-stored-layout'
import { VerifiedBadge } from './verified-badge'

/*
 * A list's entries, as a table or as cards. The table's identifying column
 * comes first, then the status, so the time left is always in view; its
 * heading sticks under the app bar while the table fits, and once it is too
 * wide the identifying column pins instead while the rest scrolls sideways.
 * On a phone the table is one row per entry: its name, what it is about, its
 * status. Cards lead with the entry's picture, for lists read by looking.
 *
 * Fields render by type through DisplaySelector. A row or a card is one big
 * link with the field links lifted above it, so nothing nests.
 */

/** A page elsewhere that a value stands for, opened in a new tab. */
export interface EntryOutLink {
  href: string
  /** The link's own short text, shown after the value ("Seer"). */
  label: string
  /** What it does, for its tooltip and screen readers ("Go to Seer"). */
  title: string
}

export interface EntryRow {
  id: string
  href: string
  fields: V2Field[]
  status?: EntryStatusView
  /** For lists of lists: the registry this entry points to. */
  openListTo?: string
  /**
   * On the Kleros list of lists: the registry this entry points to is
   * Kleros Verified, so its name carries the seal.
   */
  verified?: boolean
  /** Potentially offensive content hidden behind a reveal. */
  hidden?: boolean
  onReveal?: () => void
  /**
   * Pages elsewhere that a value stands for, by column label (a Seer market
   * beside its name). Set by the page, never taken from list data, and
   * shown only for https links.
   */
  outLinks?: Record<string, EntryOutLink>
  /**
   * Why the entry's fields could not be read (its data did not decode with
   * the list's columns): said in place of the fields, which would only be
   * dashes. The entry still opens, and its page says the same.
   */
  problem?: string
  /**
   * One figure a phone's row puts in words ("0.05 sDAI locked"), in place of
   * the column named, whose bare value would not say what it is there.
   */
  note?: { column: string; text: string }
}

// A column type or a value from an entry's file may be anything: neither is
// passed to String() unless it is text, a number or a boolean.
const normalizeType = (type?: unknown) =>
  typeof type === 'string' ? type.toLowerCase() : ''
const isImage = (field: V2Field) =>
  normalizeType(field.type) === normalizeType(ItemTypes.IMAGE)
const isGtcrAddress = (field: V2Field) =>
  normalizeType(field.type) === normalizeType(ItemTypes.GTCR_ADDRESS)
const isBareAddress = (field: V2Field) =>
  [ItemTypes.ADDRESS, ItemTypes.RICH_ADDRESS]
    .map(normalizeType)
    .includes(normalizeType(field.type))
const isPlainText = (field: V2Field) =>
  [ItemTypes.TEXT, ItemTypes.LONG_TEXT, 'text', 'long text']
    .map(normalizeType)
    .includes(normalizeType(field.type) || 'text')
/** The picture that stands beside an entry's name, where its list has one. */
const isEntryPicture = (field: V2Field) =>
  isImage(field) && !isProofLabel(field.label)
const hasValue = (field: V2Field) => {
  const value = displayableValue(field.value)
  return value !== undefined && value !== null && String(value) !== ''
}

/**
 * The columns an entry shows in a list: the list's identifiers, at most 4.
 * Images take none of those places, as every layout shows the entry's image
 * on its own (the table's thumbnail, the row's avatar, the card's cover). A
 * list whose only identifiers are images shows those, and one with neither
 * identifiers nor images its first columns.
 */
export const tableColumns = (fields: V2Field[]): V2Field[] => {
  const identifiers = fields.filter((field) => field.isIdentifier)
  const named = identifiers.filter((field) => !isImage(field))
  if (named.length > 0) return named.slice(0, 4)
  const images = [
    ...identifiers,
    ...fields.filter((field) => isImage(field) && !field.isIdentifier),
  ]
  return (images.length > 0 ? images : fields).slice(0, 4)
}

/** The entry's own value for a column, falling back to the column itself. */
const fieldFor = (entry: EntryRow, column: V2Field) =>
  entry.fields.find((f) => f.label === column.label) ?? column

/** The page's link for a column's value, if it is a safe (https) one. */
const outLinkFor = (
  entry: EntryRow,
  column?: V2Field,
): EntryOutLink | undefined => {
  const link = column?.label ? entry.outLinks?.[column.label] : undefined
  return link && isSafeNavigationUrl(link.href) ? link : undefined
}

/** The overlay link's name; a hidden entry never gives its content away. */
const openLabel = (entry: EntryRow, itemName: string, name?: string) =>
  entry.hidden
    ? `Open hidden ${itemName}`
    : name
      ? `Open ${itemName}: ${name}`
      : `Open ${itemName}`

/** A text column whose values are mostly commit hashes or keys. */
const holdsHashes = (column: V2Field, entries: EntryRow[]) =>
  planColumn(
    column,
    entries.map((entry) => fieldFor(entry, column).value),
  ).kind === 'hash'

/**
 * The row/card title: the first plain-text column (a name reads better than
 * an address) unless it holds hashes, else the first column that is not an
 * image.
 */
const splitColumns = (columns: V2Field[], entries: EntryRow[]) => {
  const textual = columns.filter((column) => !isImage(column))
  const title =
    textual.find(
      (column) => isPlainText(column) && !holdsHashes(column, entries),
    ) ?? textual[0]
  return { title, meta: textual.filter((column) => column !== title) }
}

/**
 * The table's first column: the list's own first one, unless that is a bare
 * address and one of the list's text identifiers names the entry (a token's
 * name, a contract's tag), which then leads, as in the cards. Any other
 * first column (a link, a number, a list) stays, as a text column after it
 * may hold a hash or a key, and so do columns a page adds (a Seer market's
 * question, a Stake entry's stake).
 */
const leadColumn = (columns: V2Field[]): V2Field | undefined => {
  const [first] = columns
  if (!first || !isBareAddress(first)) return first
  return (
    columns.find((column) => column.isIdentifier && isPlainText(column)) ??
    first
  )
}

const OPTIONAL_HINT = '(optional)'

/**
 * A column's name as a heading: the form's "(optional)" hint dropped. The
 * label comes from the list's own file (or, on a Stake list, from an entry
 * standing in for it), so anything but text reads as none, and it is cut
 * without a regex: a pattern with \s* around the hint backtracks
 * quadratically over a long run of spaces and froze the page.
 */
const columnLabel = (column: V2Field): string => {
  const label = typeof column.label === 'string' ? column.label : ''
  const trimmed = label.trimEnd()
  return trimmed.slice(-OPTIONAL_HINT.length).toLowerCase() === OPTIONAL_HINT
    ? trimmed.slice(0, -OPTIONAL_HINT.length).trimEnd()
    : label
}

/** Each column's heading, worked out once per set of columns, not per tick. */
const useColumnLabels = (columns: V2Field[]) => {
  const labels = useMemo(
    () => new Map(columns.map((column) => [column, columnLabel(column)])),
    [columns],
  )
  return (column: V2Field) => labels.get(column) ?? columnLabel(column)
}

const textOf = (field?: V2Field): string | undefined =>
  field && hasValue(field) && typeof field.value !== 'object'
    ? String(field.value)
    : undefined

/* Values sit in boxes that clip their overflow (for the ellipsis), so a
   link's focus ring is drawn inside it, as Segment and NavLink draw theirs. */
const insetFocus = css`
  a:focus-visible {
    outline-offset: -2px;
  }
`

/* An entry's picture on its own tile; a plate when its ink is lost. */
const Thumb = styled(PlatedImg)<{ $size?: number }>`
  display: block;
  flex: 0 0 auto;
  width: ${({ $size }) => $size ?? 32}px;
  height: ${({ $size }) => $size ?? 32}px;
  border: 1px solid var(--glass-border);
  border-radius: ${({ $size }) => (($size ?? 32) >= 40 ? 12 : 8)}px;
  object-fit: cover;
  background: var(--color-raised);
  ${inkPlate}
`

const ThumbSlot = styled.span<{ $size?: number }>`
  display: block;
  flex: 0 0 auto;
  width: ${({ $size }) => $size ?? 44}px;
  height: ${({ $size }) => $size ?? 44}px;
  border: 1px solid var(--glass-border);
  border-radius: ${({ $size }) => (($size ?? 44) >= 40 ? 12 : 8)}px;
  background: var(--color-surface);
`

/** The entry's own picture, or its empty place; never a hidden entry's. */
const EntryThumb = ({ entry, size }: { entry: EntryRow; size: number }) => {
  const image = entry.hidden
    ? undefined
    : entry.fields.find((field) => isEntryPicture(field) && hasValue(field))
  return image ? (
    <Thumb
      src={parseIpfs(String(image.value))}
      alt=""
      loading="lazy"
      side={size}
      $size={size}
    />
  ) : (
    <ThumbSlot $size={size} aria-hidden />
  )
}

const TypedValue = ({ field, line }: { field: V2Field; line?: boolean }) => {
  if (isImage(field))
    return (
      <Thumb
        src={parseIpfs(String(field.value))}
        alt={field.label || ''}
        side={32}
      />
    )
  if (isGtcrAddress(field))
    return <V2FieldDisplay field={field} showStakeBadge={false} />
  return (
    <DisplaySelector
      type={field.type || ItemTypes.TEXT}
      value={field.value as string}
      allowedFileTypes={field.allowedFileTypes as string}
      truncateLinks
      linkImage
      lineAddress={line}
    />
  )
}

/* A value with its page elsewhere beside it: the value gives way first, so
   the link stays whole in a narrow cell. */
const WithOutLink = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  max-width: 100%;

  > span:first-child {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
`

/* At least 24px tall: a target of its own beside the value it stands for. */
const OutLinkAnchor = styled.a`
  && {
    display: inline-flex;
    flex: 0 0 auto;
    align-items: center;
    gap: 4px;
    min-height: 24px;
    color: var(--color-primary);
    font-size: var(--fs-small);
    line-height: var(--lh-small);
    font-weight: 500;
    white-space: nowrap;
    text-decoration: none;
  }

  &&:hover {
    color: var(--color-primary-hover);
    text-decoration: underline;
  }
`

const FieldValue = ({
  field,
  link,
  line,
}: {
  field: V2Field
  link?: EntryOutLink
  /** The cell has room for a whole address. */
  line?: boolean
}) => {
  if (!hasValue(field)) return <Small $faint>—</Small>
  if (!link) return <TypedValue field={field} line={line} />
  const name = textOf(field)
  return (
    <WithOutLink>
      <span>
        <TypedValue field={field} />
      </span>
      <OutLinkAnchor
        href={link.href}
        target="_blank"
        rel="noopener noreferrer"
        title={link.title}
        aria-label={name ? `${link.title}: ${name}` : link.title}
      >
        {link.label}
        <CurateIcon name="external" size={12} />
      </OutLinkAnchor>
    </WithOutLink>
  )
}

/* A number that names a network, by its name; the number stays beside it. */
const ChainName = styled.span`
  > span + span {
    margin-left: 7px;
    color: var(--color-faint);
    font-size: var(--fs-small);
    font-variant-numeric: tabular-nums;
  }
`

/**
 * A column's value where the column does not name the entry: a chain id by its
 * network's name, a commit hash by its ends, anything else by its type.
 */
const ColumnValue = ({
  entry,
  column,
  label,
  line,
}: {
  entry: EntryRow
  column: V2Field
  label: string
  line?: boolean
}) => {
  const field = fieldFor(entry, column)
  const text = textOf(field)
  const chain = chainOfId(column.label, text)
  if (chain)
    return (
      <ChainName>
        <NetworkName
          network={networkIdOf(chain)}
          name={shortNetworkName(chain.name)}
          size={16}
        />
        <span>{chain.id}</span>
      </ChainName>
    )
  if (isPlainText(field) && isHashText(text))
    return (
      <ChromeAddress
        address={text}
        display={truncateMiddle(text, 8, 6)}
        copyLabel={`Copy ${label}`}
      />
    )
  return (
    <FieldValue field={field} link={outLinkFor(entry, column)} line={line} />
  )
}

/* A Kleros Verified entry's name, then the seal on its first line (a list's
   name sits over its address); the name is the part that truncates. */
const Sealed = styled.span`
  display: flex;
  align-items: flex-start;
  gap: 6px;
  min-width: 0;

  > span:first-child {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }
`

/* As tall as the name's first line, with the seal centred in it. */
const SealLine = styled.span`
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  height: 1lh;
`

const TitleValue = ({
  entry,
  field,
  link,
  line,
}: {
  entry: EntryRow
  field?: V2Field
  link?: EntryOutLink
  line?: boolean
}) => {
  const value = field ? (
    <FieldValue field={field} link={link} line={line} />
  ) : (
    '—'
  )
  return entry.verified ? (
    <Sealed>
      <span>{value}</span>
      <SealLine>
        <VerifiedBadge size={16} />
      </SealLine>
    </Sealed>
  ) : (
    <>{value}</>
  )
}

const Hidden = styled.div`
  position: relative;
  z-index: 2;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px 12px;
  min-width: 0;
  color: var(--color-muted);
  font-size: var(--fs-small);
  line-height: var(--lh-small);
`

const HiddenNotice = ({ entry }: { entry: EntryRow }) => (
  <Hidden data-hidden-notice>
    <span>Hidden: potentially offensive content.</span>
    {entry.onReveal && (
      <Button
        type="button"
        $variant="secondary"
        $size="sm"
        onClick={entry.onReveal}
      >
        Show entry
      </Button>
    )}
  </Hidden>
)

/* Nothing in it can be clicked, so it stays under the row's own link. */
const Problem = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  color: var(--color-muted);
  font-size: var(--fs-small);
  line-height: var(--lh-small);

  > span:last-child {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
`

const ProblemNotice = ({ problem }: { problem: string }) => (
  <Problem data-problem-notice>
    <StatusDot $tone="contested" aria-hidden />
    <span title={problem}>{problem}</span>
  </Problem>
)

/** What stands in for an entry's fields: the reveal, or why they are missing. */
const FieldsNotice = ({ entry }: { entry: EntryRow }) =>
  entry.hidden ? (
    <HiddenNotice entry={entry} />
  ) : entry.problem ? (
    <ProblemNotice problem={entry.problem} />
  ) : null

/**
 * One link stretched over the whole row or card; inner links sit above it.
 * Its focus ring is drawn inside the edge: a card clips what lies outside.
 */
const Overlay = styled(Link).attrs({ 'data-overlay': true })`
  position: absolute;
  inset: 0;
  z-index: 1;
  border-radius: inherit;

  &:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: -2px;
  }
`

const lifted = css`
  a:not([data-overlay]),
  button {
    position: relative;
    z-index: 2;
  }
`

const StatusSlot = ({
  entry,
  now,
  stacked,
}: {
  entry: EntryRow
  now: number
  stacked?: 'start'
}) =>
  entry.status ? (
    <EntryStatus status={entry.status} now={now} stacked={stacked} />
  ) : (
    <Small $faint>Loading status</Small>
  )

const OpenList = styled(Link)`
  position: relative;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 12px;
  border: 1px solid var(--glass-border);
  border-radius: 10px;
  background: var(--color-surface);
  color: var(--color-text);
  font-size: var(--fs-small);
  line-height: var(--lh-small);
  font-weight: 500;
  white-space: nowrap;
  text-decoration: none;
  transition: border-color var(--motion);

  &:hover {
    border-color: var(--color-border-strong);
  }
`

/** A row or a card's open control while the pointer is on it. */
const openHover = css`
  color: var(--color-primary);
  border-color: color-mix(in srgb, var(--color-primary) 55%, transparent);
`

/* The open affordance a card carries in its footer. */
const Chevron = styled.span`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border: 1px solid var(--glass-border);
  border-radius: var(--radius-pill);
  color: var(--color-faint);
  transition:
    color var(--motion),
    border-color var(--motion);

  svg {
    transform: rotate(-90deg);
  }
`

/* ---------- Table ---------- */

/** The entry's picture beside the identifying value, and with its gap. */
const THUMB = 28
const THUMB_ROOM = THUMB + 10
/** The link beside a value ("Seer ↗"), with its gap. */
const OUT_LINK_ROOM = 64

/* The table's own panel: the surface, the hairline, the 1px top highlight
   and the card shadow every other surface on the page carries. */
const TableShell = styled.div`
  position: relative;
  width: 100%;
  border: 1px solid var(--glass-border);
  border-radius: var(--radius-lg);
  background: var(--color-surface);
  box-shadow:
    inset 0 1px 0 var(--glass-highlight),
    var(--shadow-card);
`

/* The columns out of sight at the right fade in the last of the ones seen. */
const More = styled.span`
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  z-index: 4;
  width: 48px;
  border-radius: 0 var(--radius-lg) var(--radius-lg) 0;
  background: linear-gradient(to right, transparent, var(--color-surface));
  opacity: 0;
  pointer-events: none;
  transition: opacity var(--motion);

  &[data-on] {
    opacity: 1;
  }
`

const TableBox = styled.div`
  width: 100%;
  border-radius: inherit;
  overflow-x: auto;
  overscroll-behavior-x: contain;

  /* A table that fits must not be a scrollport, or its heading row cannot
     stick against the page: overflow-x auto makes overflow-y compute to
     auto, and this box never scrolls down. The consequence is deliberate
     and not a bug to "fix": a table too wide for its column keeps the
     scroller, so its heading travels with the table rather than parking
     under the app bar, and the pinned identifying column is what carries
     the reader instead. Both behaviours at once would mean a second
     heading element outside the scroller, mirroring every column width. */
  &[data-fits] {
    overflow-x: visible;
  }
`

/**
 * How wide the table's box is, and whether it has been scrolled sideways.
 * While the table fits, the heading row sticks under the app bar; once it
 * does not, the identifying column pins instead and lights its edge as soon
 * as something has scrolled under it.
 */
const useTableBox = () => {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [scrolled, setScrolled] = useState(false)
  const [atEnd, setAtEnd] = useState(false)
  useLayoutEffect(() => {
    const node = box.current
    if (!node) return undefined
    // In steps, so dragging a window's edge does not redraw every pixel.
    const measure = () => setWidth(Math.floor(node.clientWidth / 4) * 4)
    measure()
    if (typeof ResizeObserver === 'undefined') return undefined
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  // One rAF-coalesced listener: hundreds of rows must not pay for a scroll.
  useEffect(() => {
    const node = box.current
    if (!node) return undefined
    let frame = 0
    const onScroll = () => {
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        setScrolled(node.scrollLeft > 0)
        setAtEnd(node.scrollLeft + node.clientWidth >= node.scrollWidth - 8)
      })
    }
    node.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      node.removeEventListener('scroll', onScroll)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [])
  return { box, width, scrolled, atEnd }
}

const EntryTableEl = styled(Table)`
  /* Fixed layout: each column's width comes from entry-columns.ts. */
  table-layout: fixed;

  /* Doubled, so they beat the table primitive's own declarations: sticky
     cells need separated borders, and separating them is what carries the
     heading's hairline with it as the rows pass under. */
  && {
    border-collapse: separate;
    border-spacing: 0;
  }

  && thead th {
    /* The raised tint over the panel's own surface, so the rows never show
       through. Parking it under the app bar is the next rule's job, since
       only one of the two scrollports can carry it. */
    z-index: 2;
    height: 38px;
    overflow: hidden;
    text-overflow: ellipsis;
    background:
      linear-gradient(var(--color-raised), var(--color-raised)),
      var(--color-surface);
  }

  && tbody td {
    height: 48px;
    padding-top: 6px;
    padding-bottom: 6px;
  }

  /* Two lines: a list's name over its address. */
  &&[data-tall] tbody td {
    height: 60px;
  }

  /*
   * The heading parks under the app bar only where the table fits, and the
   * page is what scrolls. Inside the sideways scroller the box is the
   * nearest scrollport and never scrolls down, so the same offset would
   * push the heading down over the first rows instead of pinning it: there
   * it keeps the primitive's own top of 0 and travels with the table.
   */
  [data-fits] > && thead th {
    top: var(--app-bar-height);
  }

  /* The panel's corners stay round: no cell paints over them. */
  thead th:first-child {
    border-top-left-radius: var(--radius-lg);
  }

  thead th:last-child {
    border-top-right-radius: var(--radius-lg);
  }

  tbody tr:last-child td:first-child {
    border-bottom-left-radius: var(--radius-lg);
  }

  tbody tr:last-child td:last-child {
    border-bottom-right-radius: var(--radius-lg);
  }

  tbody td {
    overflow: hidden;
  }

  td.status > span {
    width: 100%;
  }

  /* A hidden entry's notice reads on one line: text, then the button. */
  td [data-hidden-notice] {
    flex-wrap: nowrap;
    justify-content: flex-start;
    white-space: nowrap;
  }

  td [data-hidden-notice] > span {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  td.list {
    text-align: right;
  }

  tbody td:first-child {
    font-weight: 500;
  }

  /* Amounts and counts line up down their column. */
  tbody td {
    font-variant-numeric: tabular-nums;
    transition: background var(--motion);
  }

  tbody tr[data-href]:hover td:last-child a {
    ${openHover}
  }

  /* Sideways: the identifying column stays put over the panel's surface, so
     the columns passing under it never show through, and draws its edge
     once something has. */
  @media (min-width: 721px) {
    &[data-pinned] thead th:first-child,
    &[data-pinned] tbody td:first-child {
      position: sticky;
      left: 0;
      border-right: 1px solid transparent;
    }

    &[data-pinned] tbody td:first-child {
      z-index: 1;
      background: var(--color-surface);
    }

    &[data-pinned] thead th:first-child {
      z-index: 3;
    }

    &[data-pinned] tbody tr[data-href]:hover td:first-child {
      background:
        linear-gradient(var(--color-raised), var(--color-raised)),
        var(--color-surface);
    }

    &[data-pinned][data-scrolled] thead th:first-child,
    &[data-pinned][data-scrolled] tbody td:first-child {
      border-right-color: var(--glass-border);
    }
  }

  td.open {
    text-align: right;
  }

  td.open a {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    border: 1px solid transparent;
    border-radius: var(--radius-pill);
    color: var(--color-faint);
    transition:
      color var(--motion),
      border-color var(--motion);
  }

  td.open svg {
    transform: rotate(-90deg);
  }

  @media (prefers-reduced-motion: reduce) {
    tbody td {
      transition: none;
    }
  }
`

const CellValue = styled.div`
  min-width: 0;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  ${insetFocus}

  a {
    color: var(--color-primary);
  }

  /* Words take a second line before they are cut: what tells two long names
     apart is often at their end. */
  &[data-words] {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-height: 18px;
    white-space: normal;
    overflow-wrap: anywhere;
  }

  /* So does a name with its page elsewhere beside it. */
  &[data-words] ${WithOutLink} > span:first-child {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    white-space: normal;
  }

  /* What names the entry takes more, and a link that does its second. */
  &[data-lead][data-words],
  &[data-lead][data-words] ${WithOutLink} > span:first-child {
    -webkit-line-clamp: ${NAME_LINES};
  }

  &[data-lead] > a > span:first-child {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-height: 18px;
    white-space: normal;
    overflow-wrap: anywhere;
  }
`

/* An entry nothing else names. */
const EntryId = styled.span`
  color: var(--color-muted);
  font-family: var(--font-mono);
  font-size: 13px;
  font-weight: 500;
`

/* The entry's image, then its identifying value, which is what truncates. */
const WithThumb = styled.div`
  display: flex;
  align-items: center;
  gap: ${THUMB_ROOM - THUMB}px;
  min-width: 0;

  > :last-child {
    flex: 1 1 auto;
    min-width: 0;
  }
`

const EntryTable = ({
  entries,
  columns,
  now,
  itemName,
}: {
  entries: EntryRow[]
  columns: V2Field[]
  now: number
  itemName: string
}) => {
  const navigate = useNavigate()
  const labelOf = useColumnLabels(columns)

  // Each row's open link carries its entry's name, so a links list tells
  // the rows apart (a hidden entry stays generic).
  const { title } = splitColumns(columns, entries)
  // The identifying column first, then the status, then the other fields.
  const lead = leadColumn(columns)
  // The entry's image sits beside the identifying value, as the rows' avatar
  // does, unless the image is that value.
  const thumbs =
    !!lead &&
    !isImage(lead) &&
    entries.some((entry) =>
      entry.fields.some((field) => isEntryPicture(field) && hasValue(field)),
    )
  const others = columns.filter(
    (column) => column !== lead && !(thumbs && isImage(column)),
  )
  // Lists of lists open the registry each entry points to from a column of
  // its own, beside the entry's chevron, as the cards offer it.
  const opensLists = entries.some((entry) => !!entry.openListTo)
  const planOf = (column: V2Field) =>
    planColumn(
      column,
      entries.map((entry) => fieldFor(entry, column).value),
      { lead: column === lead },
    )
  const plans = others.map(planOf)
  const { box, width, scrolled, atEnd } = useTableBox()
  const widths = columnWidths({
    width,
    status: statusWidth(
      entries.map(({ status }) =>
        status
          ? [status.label, statusDetail(status, now)]
              .filter(Boolean)
              .join(' · ')
          : '',
      ),
    ),
    lead: lead && planOf(lead),
    beside:
      (thumbs ? THUMB_ROOM : 0) +
      (entries.some((entry) => outLinkFor(entry, lead)) ? OUT_LINK_ROOM : 0),
    others: plans,
    opensLists,
  })
  const fits = width >= widths.total
  // A hidden or unreadable entry's notice goes in the field cells it blanks
  // out; only a list with no other field puts it in the identifying cell.
  const noticeInLead = !!lead && others.length === 0
  const cell = (entry: EntryRow, column: V2Field, kind: ColumnKind) => {
    const field = fieldFor(entry, column)
    const words = isPlainText(field) && !isHashText(textOf(field))
    return (
      <td key={column.label} className={kind === 'number' ? 'num' : undefined}>
        <CellValue data-words={words ? '' : undefined}>
          <ColumnValue
            entry={entry}
            column={column}
            label={labelOf(column)}
            line={widths.whole}
          />
        </CellValue>
      </td>
    )
  }
  // The identifying cell carries a Kleros Verified entry's seal, and the
  // entry's image when the list has images (never a hidden entry's).
  const leadCell = (entry: EntryRow, blank: boolean) => {
    if (!lead) return null
    const field = fieldFor(entry, lead)
    const value =
      blank && noticeInLead ? (
        <FieldsNotice entry={entry} />
      ) : entry.hidden ? (
        <Small $faint aria-hidden>
          —
        </Small>
      ) : entry.problem ? (
        // Nothing names it but its id.
        <EntryId title={entry.id}>{truncateMiddle(entry.id, 6, 4)}</EntryId>
      ) : (
        <CellValue
          data-lead=""
          data-words={isPlainText(field) ? '' : undefined}
        >
          <TitleValue
            entry={entry}
            field={field}
            link={outLinkFor(entry, lead)}
            line={widths.wholeLead}
          />
        </CellValue>
      )
    if (!thumbs) return <td>{value}</td>
    return (
      <td>
        <WithThumb>
          <EntryThumb entry={entry} size={THUMB} />
          {value}
        </WithThumb>
      </td>
    )
  }
  return (
    <TableShell>
      <TableBox ref={box} data-fits={fits ? '' : undefined}>
        <EntryTableEl
          style={{ minWidth: widths.total }}
          data-pinned={fits ? undefined : ''}
          data-scrolled={scrolled ? '' : undefined}
          data-tall={columns.some(isGtcrAddress) ? '' : undefined}
        >
          <colgroup>
            {lead && <col style={{ width: widths.lead }} />}
            <col style={{ width: widths.status }} />
            {widths.others.map((each, index) => (
              <col key={others[index].label} style={{ width: each }} />
            ))}
            {opensLists && <col style={{ width: widths.openList }} />}
            <col style={{ width: widths.open }} />
          </colgroup>
          <thead>
            <tr>
              {lead && <th title={labelOf(lead)}>{labelOf(lead)}</th>}
              <th className="status">Status</th>
              {others.map((column, index) => (
                <th
                  key={column.label}
                  className={plans[index].kind === 'number' ? 'num' : undefined}
                  title={labelOf(column)}
                >
                  {labelOf(column)}
                </th>
              ))}
              {/* Headed for screen readers only: the cells hold links. */}
              {opensLists && (
                <th className="list">
                  <VisuallyHidden>Open list</VisuallyHidden>
                </th>
              )}
              <th className="open">
                <VisuallyHidden>Open</VisuallyHidden>
              </th>
            </tr>
          </thead>
          <tbody>
            {entries.map((entry) => {
              const blank = entry.hidden || !!entry.problem
              const name =
                title && !blank
                  ? textOf(fieldFor(entry, title))
                  : entry.problem && truncateMiddle(entry.id, 6, 4)
              return (
                <tr
                  key={entry.id}
                  data-href={entry.href}
                  onClick={(event) => {
                    if ((event.target as HTMLElement).closest('a, button'))
                      return
                    navigate(entry.href)
                  }}
                >
                  {leadCell(entry, blank)}
                  <td className="status">
                    <StatusSlot entry={entry} now={now} />
                  </td>
                  {blank
                    ? others.length > 0 && (
                        <td colSpan={others.length}>
                          {!noticeInLead && <FieldsNotice entry={entry} />}
                        </td>
                      )
                    : others.map((column, at) =>
                        cell(entry, column, plans[at].kind),
                      )}
                  {opensLists && (
                    <td className="list">
                      {entry.openListTo && (
                        <OpenList to={entry.openListTo}>Open list</OpenList>
                      )}
                    </td>
                  )}
                  <td className="open">
                    <Link
                      to={entry.href}
                      aria-label={openLabel(entry, itemName, name)}
                    >
                      <CurateIcon name="chevron-down" size={14} />
                    </Link>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </EntryTableEl>
      </TableBox>
      <More aria-hidden data-on={!fits && !atEnd ? '' : undefined} />
    </TableShell>
  )
}

/* ---------- A phone's rows ---------- */

const PhoneRows = styled.ul`
  margin: 0;
  padding: 0;
  overflow: hidden;
  border: 1px solid var(--glass-border);
  border-radius: var(--radius-lg);
  background: var(--color-surface);
  list-style: none;
  box-shadow:
    inset 0 1px 0 var(--glass-highlight),
    var(--shadow-card);
`

const PhoneRow = styled.li<{ $picture: boolean }>`
  position: relative;
  display: grid;
  grid-template-columns: ${({ $picture }) =>
    $picture ? '36px minmax(0, 1fr) auto' : 'minmax(0, 1fr) auto'};
  align-items: center;
  gap: 8px 12px;
  min-height: 62px;
  padding: 10px 14px;
  ${lifted}

  & + & {
    border-top: 1px solid var(--glass-border);
  }

  &:active {
    background: var(--color-raised);
  }

  /* A notice needs the width: the status goes under it. */
  &[data-wide] > [data-status] {
    grid-column: ${({ $picture }) => ($picture ? 2 : 1)} / -1;
    justify-self: start;
  }

  &[data-wide] > [data-words] {
    grid-column: ${({ $picture }) => ($picture ? 2 : 1)} / -1;
  }

  > a[data-open-list] {
    grid-column: ${({ $picture }) => ($picture ? 2 : 1)} / -1;
    justify-self: start;
  }
`

const PhoneWords = styled.span`
  display: block;
  min-width: 0;
`

/* A name is what a reader looks for, and what tells two long ones apart is
   often at their end: it wraps before it is cut. */
const PhoneName = styled.span`
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: ${NAME_LINES + 1};
  color: var(--color-text);
  font-size: 14px;
  line-height: 20px;
  font-weight: 500;
  overflow-wrap: anywhere;

  &[data-mono] {
    font-family: var(--font-mono);
    font-size: 13px;
  }

  > span {
    display: inline-flex;
    margin-left: 6px;
    vertical-align: -3px;
  }
`

const PhoneUnder = styled.span`
  display: block;
  overflow: hidden;
  color: var(--color-muted);
  font-size: 12px;
  line-height: 18px;
  text-overflow: ellipsis;
  white-space: nowrap;

  &[data-wrap] {
    white-space: normal;
  }

  code {
    font-family: var(--font-mono);
  }
`

const PhoneStatus = styled.span`
  max-width: 152px;
`

/** An entry's fields as the ones who name entries read them. */
const entryProps = (fields: V2Field[]): EntryProp[] =>
  fields.map((field) => ({
    label: typeof field.label === 'string' ? field.label : '',
    value: textOf(field) ?? '',
    type: normalizeType(field.type) || 'text',
    identifier: !!field.isIdentifier,
  }))

/**
 * What a row says under an entry's name: the address it is about with its
 * network; where it has none, the list's other identifying values.
 */
const underName = (
  entry: EntryRow,
  line: EntryLine | undefined,
  columns: V2Field[],
): React.ReactNode[] => {
  const note = entry.note ? [entry.note.text] : []
  const at = line?.address ?? line?.name
  const network = at?.network && (
    <NetworkName key="network" network={at.networkId} name={at.network} />
  )
  if (line?.address)
    return [
      ...(network ? [network] : []),
      <code key="address">{line.address.text}</code>,
      ...note,
    ]
  if (network) return [network, ...note]
  const name = line?.name?.text.toLowerCase() ?? ''
  const others = columns.flatMap((column): React.ReactNode[] => {
    if (column.label === entry.note?.column) return []
    const field = fieldFor(entry, column)
    const value = isImage(field) ? undefined : textOf(field)?.trim()
    if (!value) return []
    const link = /^https?:\/\//i.test(value)
    const text = link ? linkText(value) : value
    if (name.includes(text.toLowerCase())) return []
    // A repository named "kleros/atq" is that link.
    if (link && name && text.toLowerCase().endsWith(`/${name}`)) return []
    if (/^(0x)?[0-9a-f]{20,}$/i.test(text))
      return [<code key={column.label}>{truncateMiddle(text, 6, 4)}</code>]
    const chain = chainOfId(column.label, text)
    return [
      chain ? (
        <NetworkName
          key={column.label}
          network={networkIdOf(chain)}
          name={shortNetworkName(chain.name)}
        />
      ) : (
        text
      ),
    ]
  })
  return [...others.slice(0, 2), ...note]
}

/** The list an entry of a list of lists points to: its logo, name, address. */
const PhoneList = styled.span`
  display: block;
  min-width: 0;

  /* The name opens the list; the rest of the row opens the entry. */
  && a {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    color: var(--color-primary);
    line-height: 20px;
    white-space: normal;
  }
`

const EntryPhoneRows = ({
  entries,
  columns,
  now,
  itemName,
}: {
  entries: EntryRow[]
  columns: V2Field[]
  now: number
  itemName: string
}) => {
  const pictures = entries.some((entry) =>
    entry.fields.some((field) => isEntryPicture(field) && hasValue(field)),
  )
  const lead = leadColumn(columns)
  const ofLists = !!lead && isGtcrAddress(lead)
  return (
    <PhoneRows>
      {entries.map((entry) => {
        const { hidden, problem } = entry
        const line =
          hidden || problem
            ? undefined
            : describeEntry(entryProps(entry.fields))
        const name = line?.name?.list ?? line?.name?.text
        const under = hidden
          ? []
          : problem
            ? [problem]
            : underName(entry, line, columns)
        return (
          <PhoneRow
            key={entry.id}
            $picture={pictures}
            data-wide={hidden ? '' : undefined}
          >
            <Overlay
              to={entry.href}
              aria-label={openLabel(
                entry,
                itemName,
                name ?? truncateMiddle(entry.id, 6, 4),
              )}
            />
            {pictures && <EntryThumb entry={entry} size={36} />}
            <PhoneWords data-words="">
              {hidden ? (
                <FieldsNotice entry={entry} />
              ) : ofLists && !problem ? (
                <PhoneList>
                  <TitleValue entry={entry} field={fieldFor(entry, lead)} />
                </PhoneList>
              ) : (
                <>
                  <PhoneName
                    data-mono={
                      !name || (line?.name?.address && !line.name.list)
                        ? ''
                        : undefined
                    }
                  >
                    {/* The dot stays with the word before it. */}
                    {name?.replace(/ · /g, '\u00A0· ') ??
                      truncateMiddle(entry.id, 6, 4)}
                    {entry.verified && (
                      <span>
                        <VerifiedBadge size={15} />
                      </span>
                    )}
                  </PhoneName>
                  {under.length > 0 && (
                    <PhoneUnder data-wrap={problem ? '' : undefined}>
                      {under.map((part, index) => (
                        <React.Fragment key={index}>
                          {index > 0 && ' · '}
                          {part}
                        </React.Fragment>
                      ))}
                    </PhoneUnder>
                  )}
                </>
              )}
            </PhoneWords>
            <PhoneStatus data-status="">
              {entry.status ? (
                <EntryStatus
                  status={entry.status}
                  now={now}
                  stacked={hidden ? undefined : 'end'}
                />
              ) : (
                <Small $faint>Loading status</Small>
              )}
            </PhoneStatus>
            {entry.openListTo && !ofLists && (
              <OpenList to={entry.openListTo} data-open-list="">
                Open list
              </OpenList>
            )}
          </PhoneRow>
        )
      })}
    </PhoneRows>
  )
}

/* ---------- Cards ---------- */

const Card = styled.article`
  position: relative;
  display: flex;
  flex-direction: column;
  min-width: 0;
  overflow: hidden;
  border: 1px solid var(--glass-border);
  border-radius: var(--radius-lg);
  background: var(--color-surface);
  box-shadow: var(--shadow-card);
  transition:
    border-color var(--motion),
    box-shadow var(--motion);
  ${lifted}

  &:hover,
  &:focus-within {
    border-color: var(--color-border-strong);
    box-shadow: var(--shadow-card-hover);
  }

  &:hover [data-chevron],
  &:focus-within [data-chevron] {
    ${openHover}
  }

  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
`

/* The entry's picture as a cover: whole, on a plain ground. */
const Cover = styled.div`
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  height: 132px;
  overflow: hidden;
  border-bottom: 1px solid var(--glass-border);
  background: var(--color-raised);

  img {
    max-width: 78%;
    max-height: 96px;
    object-fit: contain;
    border-radius: 12px;
  }
`

/**
 * A card's cover: empty while its picture's size check runs, a "not
 * previewed" label if the check or the decode fails.
 */
const CoverImage = ({ src, alt }: { src: string; alt: string }) => {
  const image = useCheckedImage(toGatewayUrl(src))
  const [broken, setBroken] = useState<string>()
  const failed =
    image.status === 'failed' ||
    (image.status === 'ready' && broken === image.src)
  return (
    <Cover data-cover ref={image.ref}>
      {failed ? (
        <ImageNotPreviewedLabel />
      ) : (
        image.status === 'ready' && (
          <img
            src={image.src}
            alt={alt}
            loading="lazy"
            onError={() => setBroken(image.src)}
          />
        )
      )}
    </Cover>
  )
}

const CoverEmpty = styled.div`
  height: 132px;
  border-bottom: 1px solid var(--glass-border);
  background: var(--color-raised);
`

/* A hidden entry's card: the cover's wash runs down to the footer with the
   notice and its reveal centred in it, so the card reads as veiled rather
   than as an empty band over an empty body. */
const Veil = styled.div`
  display: flex;
  flex: 1 1 auto;
  align-items: center;
  justify-content: center;
  min-height: 132px;
  padding: 24px 18px;
  background: var(--color-raised);

  [data-hidden-notice] {
    flex-direction: column;
    justify-content: center;
    gap: 14px;
    text-align: center;
  }
`

const CardBody = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
  flex: 1 1 auto;
  min-width: 0;
  padding: 18px 18px 0;
`

const CardTitle = styled.div`
  overflow: hidden;
  color: var(--color-text);
  font-family: var(--font-display);
  font-size: 19px;
  line-height: 24px;
  font-weight: 500;
  letter-spacing: -0.02em;
  text-overflow: ellipsis;
  white-space: nowrap;
  ${insetFocus}

  /* A list of sentences (markets' questions) or links, in the size of text. */
  &[data-long] {
    font-family: var(--font-sans);
    font-size: 15px;
    line-height: 20px;
    letter-spacing: -0.005em;
  }

  /* As in the table, a name or a link that names the entry wraps before it
     is cut: two long ones often differ only at their end. */
  &[data-words],
  &[data-words] ${WithOutLink} > span:first-child,
  > a > span:first-child {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: ${NAME_LINES + 1};
    white-space: normal;
    overflow-wrap: anywhere;
  }

  /* The page elsewhere beside it goes under it when it needs the width. */
  &[data-words] ${WithOutLink} {
    flex-wrap: wrap;
    gap: 2px 10px;
  }
`

/** The width of a usual name (planColumn) past which a list's names wrap. */
const LONG_NAMES = 330

/* Each label over its value, so the value (often an address) gets the
   card's full width. */
const CardFields = styled.dl`
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: 0;
  ${insetFocus}

  > div {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  dt {
    display: flex;
    min-width: 0;
  }

  dt > span {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  dd {
    min-width: 0;
    margin: 0;
    overflow: hidden;
    color: var(--color-text);
    font-size: var(--fs-small);
    line-height: var(--lh-small);
    font-variant-numeric: tabular-nums;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
`

const CardFooter = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-top: 16px;
  padding: 14px 18px 16px;
  border-top: 1px solid var(--glass-border);

  /* Straight under the veil, whose wash ends at the footer's hairline. */
  ${Veil} + & {
    margin-top: 0;
  }

  /* The status gives way first: the way out stays whole. */
  > :first-child {
    min-width: 0;
  }
`

const CardWays = styled.div`
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 10px;
`

const EntryCards = ({
  entries,
  columns,
  now,
  itemName,
}: {
  entries: EntryRow[]
  columns: V2Field[]
  now: number
  itemName: string
}) => {
  const { title, meta } = splitColumns(columns, entries)
  const long =
    !!title &&
    planColumn(
      title,
      entries.map((entry) => fieldFor(entry, title).value),
      { lead: true },
    ).need > LONG_NAMES
  const labelOf = useColumnLabels(columns)
  const listHasImages = entries.some((entry) =>
    entry.fields.some((field) => isImage(field) && hasValue(field)),
  )
  // Four cards across at 1440 and 1280, as on the base: 4 x 272 + 3 x 16 =
  // 1136 fits the 1168px column at 1280 with room for a classic scrollbar
  // (about 17px). A list with pictures asks 12px more, so just under those
  // widths its covers keep three wider cards to a row.
  return (
    <Grid $min={listHasImages ? 272 : 260}>
      {entries.map((entry) => {
        const image = entry.fields.find(
          (field) => isImage(field) && hasValue(field),
        )
        const titleField = title ? fieldFor(entry, title) : undefined
        const name = textOf(titleField)
        const src = image ? parseIpfs(String(image.value)) : undefined
        return (
          <Card key={entry.id}>
            <Overlay
              to={entry.href}
              aria-label={openLabel(entry, itemName, name)}
            />
            {entry.hidden ? (
              <Veil>
                <HiddenNotice entry={entry} />
              </Veil>
            ) : (
              listHasImages &&
              (src ? (
                <CoverImage src={src} alt={image?.label || ''} />
              ) : (
                <CoverEmpty aria-hidden />
              ))
            )}
            {!entry.hidden && (
              <CardBody>
                {entry.problem ? (
                  <FieldsNotice entry={entry} />
                ) : (
                  <>
                    <CardTitle
                      data-words={
                        titleField && isPlainText(titleField) ? '' : undefined
                      }
                      data-long={long ? '' : undefined}
                    >
                      <TitleValue
                        entry={entry}
                        field={titleField}
                        link={outLinkFor(entry, title)}
                      />
                    </CardTitle>
                    {meta.length > 0 && (
                      <CardFields>
                        {meta.slice(0, 3).map((column) => (
                          <div key={column.label}>
                            <dt title={labelOf(column)}>
                              <Label $tone="faint">{labelOf(column)}</Label>
                            </dt>
                            <dd>
                              <ColumnValue
                                entry={entry}
                                column={column}
                                label={labelOf(column)}
                              />
                            </dd>
                          </div>
                        ))}
                      </CardFields>
                    )}
                  </>
                )}
              </CardBody>
            )}
            <CardFooter>
              <StatusSlot entry={entry} now={now} stacked="start" />
              <CardWays>
                {entry.openListTo && (
                  <OpenList to={entry.openListTo}>Open list</OpenList>
                )}
                <Chevron data-chevron aria-hidden>
                  <CurateIcon name="chevron-down" size={14} />
                </Chevron>
              </CardWays>
            </CardFooter>
          </Card>
        )
      })}
    </Grid>
  )
}

/* ---------- Which one ---------- */

/** Where a table becomes one row per entry. */
const PHONE = '(max-width: 720px)'

const LoadingNote = styled(Surface)`
  color: var(--color-muted);
  font-size: var(--fs-small);
  line-height: var(--lh-small);
`

export const EntryList = ({
  layout,
  entries,
  columns,
  now,
  itemName = 'entry',
  itemNamePlural = 'entries',
  loading,
  emptyAction,
  emptyTitle,
  emptyLine = 'Change the filters or search, or be the first to submit.',
}: {
  layout: ListLayout
  entries: EntryRow[]
  columns: V2Field[]
  now: number
  itemName?: string
  itemNamePlural?: string
  loading?: boolean
  emptyAction?: React.ReactNode
  /** The empty state's title; by default it says that nothing matches. */
  emptyTitle?: string
  /** The line under it; the page says why the list is empty. */
  emptyLine?: string
}) => {
  const narrow = useMediaQuery(PHONE)
  if (loading && entries.length === 0)
    return (
      <LoadingNote $padding="compact" role="status">
        Loading {itemNamePlural}…
      </LoadingNote>
    )
  if (entries.length === 0)
    return (
      <Surface $padding="none">
        <EmptyState
          icon="list"
          titleAs="h2"
          title={emptyTitle ?? `No ${itemNamePlural} match`}
          action={emptyAction}
        >
          {emptyLine}
        </EmptyState>
      </Surface>
    )
  const Entries =
    layout === 'cards' ? EntryCards : narrow ? EntryPhoneRows : EntryTable
  return (
    <Entries
      entries={entries}
      columns={columns}
      now={now}
      itemName={itemName}
    />
  )
}

export default EntryList
