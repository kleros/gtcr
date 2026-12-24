import React from 'react'
import styled from 'styled-components'
import { ItemTypes } from '@kleros/gtcr-encoder'
import { parseIpfs } from 'utils/ipfs-parse'
import { toGatewayUrl } from 'utils/image-guard'
import { describeEntry, isProofLabel } from 'utils/entry-name'
import { useCheckedImage } from 'hooks/use-checked-image'
import { ImageNotPreviewedLabel } from 'components/image-not-previewed'
import { EntryWords } from 'components/curate/entry-line'
import { useObjectUrl } from './fields'
import { isEmptyField, type SubmissionValues } from './form'

/*
 * The entry as the list's rows will read it, at the head of the panel, like
 * the item at the head of a checkout: its logo at the size readers see it
 * and the name its fields make (utils/entry-name.ts, the rule every row
 * uses), so a wrong logo or a typo shows before it costs a deposit.
 */

const Row = styled.div<{ $thumb: boolean }>`
  display: grid;
  grid-template-columns: ${({ $thumb }) =>
    $thumb ? '44px minmax(0, 1fr)' : 'minmax(0, 1fr)'};
  align-items: center;
  gap: 12px;
  min-height: 44px;
`

const Thumb = styled.span`
  display: block;
  width: 44px;
  height: 44px;
  overflow: hidden;
  border: 1px solid var(--glass-border);
  border-radius: 12px;
  background: var(--color-raised);

  img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
`

const Waiting = styled.span`
  display: block;
  min-width: 0;
  color: var(--color-muted);
  font-size: 12px;
  line-height: 18px;

  b {
    display: block;
    font-size: 14px;
    line-height: 20px;
    font-weight: 500;
  }
`

export const EntryPreview = ({
  columns,
  values,
  itemName,
}: {
  columns: Column[]
  values: SubmissionValues
  itemName: string
}) => {
  // A proof (a screenshot, a scan) is not the entry's picture: rows leave
  // it out, and so does this one.
  const logo = columns.find(
    (column) => column.type === ItemTypes.IMAGE && !isProofLabel(column.label),
  )
  const value = logo ? values[logo.label] : undefined
  const file = value instanceof File ? value : undefined
  const objectUrl = useObjectUrl(file)
  // A stored value is size-checked; the user's own picked file is shown as is.
  const stored = useCheckedImage(
    !file && typeof value === 'string' && value
      ? toGatewayUrl(parseIpfs(value))
      : null,
  )
  const image = objectUrl || (stored.status === 'ready' ? stored.src : '')
  const notPreviewed = !file && !!value && stored.status === 'failed'

  const entry = describeEntry(
    columns.flatMap((column) => {
      const text = values[column.label]
      return typeof text === 'string' && !isEmptyField(column, text)
        ? {
            label: column.label,
            value: text.trim(),
            type: String(column.type),
            identifier: !!column.isIdentifier,
          }
        : []
    }),
  )

  const waitingFor = columns
    .filter(({ type }) => type !== ItemTypes.IMAGE && type !== ItemTypes.FILE)
    .slice(0, 3)
    .map(({ label }) => label)
    .join(' · ')

  return (
    <Row
      $thumb={!!logo}
      role="group"
      aria-label={`Preview of your ${itemName} as a row in the list`}
    >
      {logo && (
        <Thumb aria-hidden={!notPreviewed} ref={stored.ref}>
          {notPreviewed ? (
            <ImageNotPreviewedLabel side={44} />
          ) : (
            image && <img src={image} alt="" />
          )}
        </Thumb>
      )}
      {entry?.name ? (
        <EntryWords entry={entry} />
      ) : (
        <Waiting>
          <b>Your {itemName}</b>
          {waitingFor || 'Shows here as you fill the form'}
        </Waiting>
      )}
    </Row>
  )
}

export default EntryPreview
