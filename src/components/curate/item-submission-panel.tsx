import React, { useState } from 'react'
import styled, { css } from 'styled-components'
import useUrlChainId from 'hooks/use-url-chain-id'
import { useAttachment } from 'hooks/use-attachment'
import { storedFileUrl } from 'utils/ipfs-parse'
import UnverifiedLink from 'components/unverified-link'
import { CurateIcon } from './icons'
import {
  Body,
  Button,
  ButtonLink,
  Row,
  SkeletonBlock,
  VisuallyHidden,
} from './primitives'
import {
  EntryFields,
  FieldRow,
  isGtcrAddressField,
  type EntryField,
} from './item-standard-fields'
import { CopyId } from './item-hero-facts'
import { Notice } from './item-standard-notice'
import {
  HERO_LEAD_BESIDE,
  HERO_LEAD_GAP,
  HERO_LEAD_ROW_MIN,
  ImagePlate,
  PlateThumbs,
  ItemMediaBand,
  entryMedia,
  heroPicture,
} from './item-media-band'
import { ItemRewardWithdrawal } from './item-reward-withdrawal'

/*
 * Everything the entry says, in one place, straight under its name: a
 * region of the entry page's hero, opened by an inset hairline, and not a
 * panel inside a panel (DESIGN.md).
 *
 * In reading order: the entry's pictures, on the left with the first rows
 * beside them; its files; what only the linked list of a list-of-lists
 * entry can say about itself; every field, identifiers included; the item
 * ID, which closes the list; then what this account can claim from the
 * entry's appeals. Nothing is reserved for a field or a picture the entry
 * does not have.
 *
 * The region is complete, so what the hero sets large is here as well: the
 * title reads as a labelled row under its own column name, which the
 * hero's display line cannot say. The one exception is an entry's one
 * picture where the hero stacks: the page then draws it above the fields
 * itself (`leadsWithPicture` is off).
 */

/* The first row's own padding carries the space under the hairline. */
const Region = styled.div<{ $picture?: boolean }>`
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding-top: ${({ $picture }) => ($picture ? '20px' : '8px')};
  border-top: 1px solid var(--glass-border);
`

/*
 * Everything the lead plate can stand beside:
 * the files, the linked list and the field rows, with the region's own
 * space between them. The lead plate opens it.
 *
 * Wide enough (HERO_LEAD_BESIDE), the plate sits on the left, up to 420px,
 * and what follows runs beside it in the rest of the measure: each field
 * row is a grid, a formatting context of its own, so beside the plate it
 * narrows to the room left and, once past the plate's foot, takes the full
 * measure again (the list is set as blocks for that; as a flex column it
 * would narrow as a whole). The round-5 audit found a 420px plate alone at
 * the top of the details with an empty block of about 377 by 196 beside
 * it. With nothing to run beside it, or too narrow for both, the plate
 * takes the measure's whole width above the rest, the picture contained on
 * its quiet fill, so no hole is left beside it either way. A flow root, so
 * the region holds the plate's whole height when the rows end first.
 */
const Flow = styled.div<{ $beside: boolean }>`
  display: flow-root;

  > * + * {
    margin-top: ${HERO_LEAD_GAP}px;
  }

  ${({ $beside }) =>
    $beside &&
    css`
      @media ${HERO_LEAD_BESIDE} {
        > [data-hero-picture] {
          float: left;
          /* Round 8 trial: a portrait plate on the left, the rows stacked
             beside it. Never so wide that the rows beside it drop under
             HERO_LEAD_ROW_MIN: a value column narrower than that clipped
             a chain chip and broke addresses mid-word near the
             threshold. */
          width: min(
            var(--plate-width, 220px),
            45%,
            100% - ${HERO_LEAD_ROW_MIN}px
          );
          /* 12px, and the rows' own 12px inset, set them 24px off the
             plate, as a row's label is off its value. */
          margin: 0 12px ${HERO_LEAD_GAP}px 0;
        }

        /* The first row's own padding would set its text 11px under the
           plate's top edge. */
        > [data-hero-picture] + * {
          margin-top: -8px;
        }

        /* The plate takes the picture's own shape, square until that is
           known, so no bars are left round it; a very tall or very wide
           one keeps to these bounds and is contained. */
        > [data-hero-picture] > figure > button {
          height: auto;
          aspect-ratio: var(--plate-ratio, 1);
        }

        /* The rows' 12px bleed is moved from each row to the list: a row
           beside the float is fitted into the room it leaves and lost its
           negative right margin, so it ended 12px short of the rows past
           the plate's foot. Now every row ends on the same line. */
        > dl {
          display: block;
          /* Sides only: the space above stays the flow's own. */
          margin-right: -12px;
          margin-left: -12px;
        }

        > dl > div {
          margin-right: 0;
          margin-left: 0;
        }
      }
    `}
`

/*
 * What the hero's title cannot say about the list a list-of-lists entry
 * points to: the list's own description, and the two ways into it. The
 * logo, the name and the address are not drawn again here — the title
 * above sets all three at display size, and since round 4 folded this
 * region into the same box they would read as a stutter 120px apart.
 *
 * A divider under it only when fields follow; when only the claim does,
 * its own top border is the one line.
 */
const RegistryBlock = styled.div<{ $divided: boolean }>`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 12px;
  ${({ $divided }) =>
    $divided &&
    `
    padding-bottom: 16px;
    border-bottom: 1px solid var(--glass-border);
  `}
`

/** What the item pages resolve for a linked registry's meta evidence. */
export interface LinkedRegistryState {
  file?: MetaEvidence
  error?: unknown
}

/** A wide picture is a screenshot: it gets more width than a logo. */
const WIDE = 1.35
const plateShape = (ratio?: number) =>
  ({
    '--plate-ratio': ratio && Math.min(2.4, Math.max(0.7, ratio)).toFixed(3),
    '--plate-width': ratio && ratio > WIDE ? '240px' : undefined,
  }) as React.CSSProperties

export const ItemSubmissionPanel = ({
  fields,
  item,
  errors = [],
  retry,
  loading = false,
  linkedRegistry,
  registryAddress,
  kind = 'standard',
  leadsWithPicture = false,
}: {
  /**
   * Every field of the entry, with its value. Only an entry's one picture
   * is held back, since the page places it (under the hero's clock, or here
   * with `leadsWithPicture`); the title the hero sets large keeps its labelled row,
   * so the region is the whole submission.
   */
  fields: EntryField[]
  item?: SubgraphItem
  /** Why the entry's own file could not be read. */
  errors?: string[]
  /** Offered with those notices: a way to read the file that failed again. */
  retry?: React.ReactNode
  loading?: boolean
  /**
   * On a list of lists, the list the entry points to, which the page read
   * the file for: the field the seal reads, never simply the entry's first
   * field (a Standard entry's file orders its own columns).
   */
  linkedRegistry?: LinkedRegistryState | false | null
  registryAddress?: string
  /**
   * Standard lists claim their appeal fee rewards here; Stake lists settle
   * rewards elsewhere, so they get no claim.
   */
  kind?: 'standard' | 'stake'
  /**
   * Draw the entry's one picture here, first, ahead of the files and the
   * rows: the page asks for it wherever the hero has two columns
   * (useHeroPictureSide).
   */
  leadsWithPicture?: boolean
}) => {
  const urlChainId = useUrlChainId()
  const openAttachment = useAttachment()

  const { file: linkedFile, error: linkedError } = linkedRegistry || {}
  const { metadata: linkedMetadata, fileURI } = linkedFile || {}
  const policyUrl = storedFileUrl(fileURI)
  const { tcrTitle, tcrDescription } = linkedMetadata || {}
  const linkedErrorMessage =
    linkedError instanceof Error ? linkedError.message : String(linkedError)
  const linkedAddress = linkedMetadata ? registryAddress : undefined
  const linkedHref =
    linkedAddress && urlChainId
      ? `/tcr/${urlChainId}/${linkedAddress}`
      : undefined
  // The block is drawn only when it holds something the title does not.
  const linkedExtras = !!(tcrDescription || fileURI || linkedHref)

  const found = entryMedia(fields)
  // One picture is the common case: the page places it (under the hero's
  // clock, or first in here with leadsWithPicture), and the band is left
  // with the files. Two or more stay in the band, which has the column's whole
  // measure for them — in the hero's right-hand column a gallery would
  // stack into a column of its own.
  const single = heroPicture(fields)
  // Only the fields a picture or a file plate draws stay out of the rows
  // below. The title field is not one of them: the hero sets it large
  // without saying which column it is, so it reads here as a labelled row
  // as well.
  const drawn = new Set<EntryField>([
    ...found.images.map((image) => image.field),
    ...found.files.map((file) => file.field),
  ])
  const rows = fields.filter((field) => {
    if (drawn.has(field)) return false
    // The hero's title already draws the list that field names — mark,
    // name and address — so the field itself does not read again here.
    if (linkedMetadata && isGtcrAddressField(field)) return false
    return true
  })

  const claim =
    kind === 'standard' ? <ItemRewardWithdrawal item={item} /> : null

  // The picture this region opens with: the page's one picture when it asks
  // for it here, or, with two or more, always (round 9): the first as the
  // portrait plate on the left, the others as small plates under it, the
  // field rows beside them, as the one picture stands.
  const gallery = found.images.length >= 2 ? found.images : undefined
  const lead = gallery ? gallery[0] : leadsWithPicture ? single : undefined
  const extras = gallery ? gallery.slice(1) : []
  const [ratio, setRatio] = useState<number>()
  const bandMedia =
    single || gallery ? { images: [], files: found.files } : found
  const linkedBlock = !!linkedMetadata && linkedExtras
  const itemID = typeof item?.itemID === 'string' ? item.itemID : undefined
  // Whether anything follows the lead plate to run beside it: with
  // nothing, it takes the measure's whole width.
  const besideContent =
    bandMedia.images.length > 0 ||
    bandMedia.files.length > 0 ||
    linkedBlock ||
    rows.length > 0 ||
    !!itemID

  if (!loading && item && errors.length > 0)
    return (
      <Region id="item-submission">
        <VisuallyHidden as="h2">Full details</VisuallyHidden>
        {errors.map((error, index) => (
          <Notice key={index} tone="contested" role="alert">
            {error}
          </Notice>
        ))}
        {retry && <Row>{retry}</Row>}
        {claim}
      </Region>
    )

  if (loading)
    return (
      <Region id="item-submission" aria-busy="true" $picture>
        <SkeletonBlock $height="20px" />
        <SkeletonBlock $height="20px" $width="70%" />
        <SkeletonBlock $height="20px" $width="55%" />
        <SkeletonBlock $height="20px" $width="62%" />
      </Region>
    )

  return (
    <Region id="item-submission" aria-label="Full details" $picture={!!lead}>
      <VisuallyHidden as="h2">Full details</VisuallyHidden>
      {!!linkedError && (
        <Notice tone="contested" role="alert">
          Malformed submission: the linked registry could not be read (
          {linkedErrorMessage}).
        </Notice>
      )}
      {fields.length === 0 && (
        <Notice tone="contested">
          This entry does not pass the validation checks. Review it carefully.
        </Notice>
      )}
      {/* With nothing in it, it is not drawn, so it adds no gap. */}
      {(lead || besideContent) && (
        <Flow $beside={!!lead && besideContent}>
          {lead && (
            <div data-hero-picture="" style={plateShape(ratio)}>
              <ImagePlate image={lead} layout="lead" onRatio={setRatio} />
              {extras.length > 0 && (
                <PlateThumbs>
                  {extras.map((image, index) => (
                    <ImagePlate
                      key={`${image.field.label ?? 'picture'}-${index}`}
                      image={image}
                      layout="thumb"
                    />
                  ))}
                </PlateThumbs>
              )}
            </div>
          )}
          <ItemMediaBand media={bandMedia} />
          {/* Only what the title above leaves unsaid about that list. */}
          {linkedBlock && (
            <RegistryBlock $divided={rows.length > 0}>
              {tcrDescription && <Body $muted>{tcrDescription}</Body>}
              {(fileURI || linkedHref) && (
                <Row $gap={8} $wrap>
                  {fileURI && !policyUrl && (
                    <UnverifiedLink value={fileURI}>Its policy</UnverifiedLink>
                  )}
                  {policyUrl && (
                    <Button
                      type="button"
                      $variant="ghost"
                      $size="sm"
                      aria-label={`${tcrTitle || 'Linked list'} listing policy`}
                      onClick={() => openAttachment(policyUrl, true)}
                    >
                      <CurateIcon name="policy" size={14} />
                      Its policy
                    </Button>
                  )}
                  {linkedHref && (
                    <ButtonLink to={linkedHref} $variant="secondary" $size="sm">
                      Open list
                      <CurateIcon name="external" size={14} />
                    </ButtonLink>
                  )}
                </Row>
              )}
            </RegistryBlock>
          )}
          {/* Across the column, with no track kept for a picture. Beside the
            lead plate, the first rows take the room it leaves. */}
          {(rows.length > 0 || itemID) && (
            <EntryFields fields={rows}>
              {itemID && (
                <FieldRow>
                  <dt>Item ID</dt>
                  <dd>
                    <CopyId id={itemID} />
                  </dd>
                </FieldRow>
              )}
            </EntryFields>
          )}
        </Flow>
      )}
      {claim}
    </Region>
  )
}

export default ItemSubmissionPanel
