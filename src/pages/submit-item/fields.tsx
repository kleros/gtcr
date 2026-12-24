import React, { useEffect, useId, useRef, useState } from 'react'
import styled, { css } from 'styled-components'
import { ItemTypes } from '@kleros/gtcr-encoder'
import { parseIpfs } from 'utils/ipfs-parse'
import { toGatewayUrl } from 'utils/image-guard'
import { pickedImageProblem } from 'utils/picked-image'
import { useCheckedImage } from 'hooks/use-checked-image'
import { ImageNotPreviewedLabel } from 'components/image-not-previewed'
import { asSentence } from 'utils/string'
import { normalizeDecimalInput } from 'utils/decimal-input'
import {
  networkIdOf,
  parseRichAddress,
  references,
  richAddressFromLink,
  shortNetworkName,
} from 'utils/rich-address'
import NetworkLogo from 'components/network-logo'
import { Button } from 'components/curate/primitives'
import { CurateIcon } from 'components/curate/icons'
import {
  DROP_HINT,
  DROP_REPLACE,
  FileDropWell,
  useFileDrop,
} from 'components/file-drop'
import Select from 'components/ui/Select'
import Switch from 'components/ui/Switch'
import { formatFileSize } from './amounts'
import { allowedExtensions, extensionList, fileTypeProblem } from './file-types'
import { isRequired, withWebScheme, type FieldValue } from './form'
import { Roles, useAtlasProvider } from '@kleros/kleros-app'
import { atlasUploadProblem } from 'utils/upload-restrictions'
import { toPng } from 'utils/image-to-png'

/*
 * One field per column of the list: its label, with "Optional" on the
 * columns that are; the column's description, above the control so it is
 * read before typing and a phone's keyboard never covers it; the control;
 * then what is wrong with the value, or what is known about it. Values keep
 * the shape the encoders expect (strings; a File while an upload is stashed,
 * resolved at submit time).
 */

const IMAGE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/svg+xml',
])
const integer = new Intl.NumberFormat('en-US')
const IMAGE_MAX_MB = 2
const FILE_MAX_MB = 4
const chainOptions = references.filter((reference) => !reference.deprecated)
const CHAIN_KEYS = references.map(networkIdOf)
const DEFAULT_CHAIN_KEY = CHAIN_KEYS[0]

/**
 * The chain a stored rich address starts with ("eip155:100:…"), read by its
 * prefix rather than by parsing the whole value: text the parser cannot
 * split (a pasted "gno:0x…", a raw TON "0:…") still reads under the chain
 * that was picked. No two keys can both match: neither half holds a colon.
 */
const storedChainKey = (text: string): string | undefined =>
  CHAIN_KEYS.find((key) => text.startsWith(`${key}:`))

const Shell = styled.div`
  display: flex;
  flex-direction: column;
  min-width: 0;
  scroll-margin-block: 24px;
`

const LabelRow = styled.div`
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
`

const FieldLabel = styled.label`
  color: var(--color-text);
  font-size: var(--fs-body-lg);
  line-height: 22px;
  font-weight: 500;
  letter-spacing: -0.01em;
`

const Optional = styled.span`
  flex: 0 0 auto;
  color: var(--color-muted);
  font-size: var(--fs-small);
  line-height: var(--lh-small);
`

const Hint = styled.p`
  margin: 2px 0 0;
  max-width: 76ch;
  color: var(--color-muted);
  font-size: var(--fs-small);
  line-height: var(--lh-small);
  text-wrap: pretty;
`

const Control = styled.div<{ $short?: boolean }>`
  margin-top: 8px;
  min-width: 0;

  /* A number is a few digits: a field as wide as the page would say
     otherwise. */
  @media (min-width: 521px) {
    max-width: ${({ $short }) => ($short ? '220px' : 'none')};
  }
`

/* The notes' own places are always there, so what arrives in one is read
   out; an empty one takes no room. */
const Notes = styled.div`
  > :not(:empty) {
    margin-top: 8px;
  }
`

const ErrorText = styled.p`
  display: flex;
  align-items: flex-start;
  gap: 6px;
  margin: 8px 0 0;
  color: var(--color-danger);
  font-size: var(--fs-small);
  line-height: var(--lh-small);
  font-weight: 500;

  > svg {
    flex: 0 0 auto;
    margin-top: 2px;
  }
`

const controlStyles = css`
  width: 100%;
  min-width: 0;
  border: 1px solid var(--glass-border);
  border-radius: var(--radius);
  background: var(--color-raised);
  color: var(--color-text);
  font-size: var(--fs-body-lg);
  line-height: var(--lh-body-lg);
  transition:
    border-color var(--motion),
    box-shadow var(--motion),
    background var(--motion);

  &::placeholder {
    color: var(--color-faint);
  }

  &:focus {
    outline: none;
  }

  &:disabled {
    color: var(--color-muted);
    cursor: not-allowed;
    opacity: 0.7;
  }

  /*
   * The global form reset paints text inputs and textareas with !important.
   * The doubled class outranks it, so every control here keeps one fill,
   * the focus ring and the invalid border.
   */
  && {
    border-color: var(--glass-border) !important;
    background: var(--color-raised) !important;
  }

  &&:hover:not(:disabled):not(:focus):not([aria-invalid='true']) {
    border-color: var(--color-border-strong) !important;
  }

  &&:focus {
    border-color: var(--color-primary) !important;
    box-shadow: 0 0 0 4px var(--color-primary-soft) !important;
  }

  &&[aria-invalid='true'] {
    border-color: var(--color-danger) !important;
  }

  &&[aria-invalid='true']:focus {
    box-shadow: 0 0 0 4px var(--color-danger-soft) !important;
  }
`

const Input = styled.input`
  ${controlStyles}
  height: 44px;
  padding: 0 14px;
`

const MonoInput = styled(Input)`
  font-family: var(--font-mono);
  font-size: var(--fs-body);
  font-variant-numeric: tabular-nums;
`

const TextArea = styled.textarea`
  ${controlStyles}
  min-height: 104px;
  padding: 11px 14px;
  font-family: inherit;
  resize: vertical;
`

/** Chain picker and address as one field, like a phone number's country code. */
const Joined = styled.div<{ $invalid?: boolean }>`
  display: grid;
  grid-template-columns: minmax(150px, 210px) minmax(0, 1fr);
  align-items: stretch;
  height: 44px;
  border: 1px solid
    ${({ $invalid }) =>
      $invalid ? 'var(--color-danger)' : 'var(--glass-border)'};
  border-radius: var(--radius);
  background: var(--color-raised);
  transition:
    border-color var(--motion),
    box-shadow var(--motion);

  &:hover {
    border-color: ${({ $invalid }) =>
      $invalid ? 'var(--color-danger)' : 'var(--color-border-strong)'};
  }

  &:focus-within {
    border-color: ${({ $invalid }) =>
      $invalid ? 'var(--color-danger)' : 'var(--color-primary)'};
    box-shadow: 0 0 0 4px
      ${({ $invalid }) =>
        $invalid ? 'var(--color-danger-soft)' : 'var(--color-primary-soft)'};
  }

  @media (max-width: 520px) {
    grid-template-columns: 1fr;
    height: auto;
  }
`

/**
 * The address half of Joined: no fill, border or ring of its own (the
 * wrapper draws them), with the doubled class outranking the global reset.
 */
const JoinedInput = styled.input`
  width: 100%;
  min-width: 0;
  height: 100%;
  padding: 0 14px;
  border: 0;
  color: var(--color-text);
  font-family: var(--font-mono);
  font-size: var(--fs-body);
  line-height: var(--lh-body);
  font-variant-numeric: tabular-nums;

  &::placeholder {
    color: var(--color-faint);
  }

  &:disabled {
    color: var(--color-muted);
    cursor: not-allowed;
    opacity: 0.7;
  }

  && {
    outline: none;
    border-radius: 0 var(--radius) var(--radius) 0 !important;
    background: transparent !important;
    box-shadow: none !important;
  }

  @media (max-width: 520px) {
    height: 44px;

    &&,
    &&:hover {
      border-top: 1px solid var(--glass-border) !important;
      border-radius: 0 0 var(--radius) var(--radius) !important;
    }
  }
`

/*
 * The chain half of Joined: the app's Select (glass listbox) with its own
 * field chrome removed, since the wrapper draws the border and the ring.
 */
const SelectWrap = styled.div`
  position: relative;
  min-width: 0;
  border-right: 1px solid var(--glass-border);

  .ui-select {
    display: block;
    width: 100%;
    height: 100%;
  }

  && .ui-select-trigger {
    height: 100%;
    min-height: 0;
    padding: 0 12px 0 14px;
    border: 0;
    border-radius: var(--radius) 0 0 var(--radius);
    background: transparent;
    box-shadow: none;
    font-size: var(--fs-body);
    line-height: var(--lh-body);
    font-weight: 500;
  }

  && .ui-select-trigger:disabled {
    color: var(--color-muted);
  }

  @media (max-width: 520px) {
    height: 44px;
    border-right: 0;

    && .ui-select-trigger {
      border-radius: var(--radius) var(--radius) 0 0;
    }
  }
`

const SwitchRow = styled.label`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  min-height: 44px;
  padding: 0 14px;
  border: 1px solid var(--glass-border);
  border-radius: var(--radius);
  background: var(--color-raised);
  color: var(--color-text);
  font-size: var(--fs-body);
  line-height: var(--lh-body);
  cursor: pointer;
`

const Thumb = styled.div`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 56px;
  height: 56px;
  overflow: hidden;
  border: 1px solid var(--glass-border);
  border-radius: var(--radius);
  background: var(--glass);
  color: var(--color-faint);

  img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
`

/*
 * The file name and the hint wrap rather than run past the zone: in the
 * phones' column layout the text block spans the zone's width, and a name
 * with no spaces breaks where it must.
 */
const DropText = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex: 1;
  min-width: 0;
  color: var(--color-text);
  font-size: var(--fs-body);
  line-height: var(--lh-body);
  overflow-wrap: anywhere;

  span {
    color: var(--color-faint);
    font-size: var(--fs-small);
    line-height: var(--lh-small);
  }

  @media (max-width: 520px) {
    align-self: stretch;
  }
`

const DropActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
`

const HiddenInput = styled.input`
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
`

const FileLink = styled.a`
  color: var(--color-primary);
  font-weight: 500;
  text-decoration: none;

  &:hover {
    text-decoration: underline;
  }
`

const UploadGlyph = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
    <path
      d="M12 16V5m0 0l-4 4m4-4l4 4M5 15v3a2 2 0 002 2h10a2 2 0 002-2v-3"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
)

const Problem = ({
  children,
  ...rest
}: { children: React.ReactNode } & React.HTMLAttributes<HTMLElement>) => (
  <ErrorText {...rest}>
    <CurateIcon name="dispute" size={14} />
    <span>{children}</span>
  </ErrorText>
)

/** An object URL for a stashed file, revoked when it changes. */
export const useObjectUrl = (file?: File): string => {
  const [url, setUrl] = useState('')
  useEffect(() => {
    if (!file) {
      setUrl('')
      return
    }
    const next = URL.createObjectURL(file)
    setUrl(next)
    return () => URL.revokeObjectURL(next)
  }, [file])
  return url
}

/** Same acceptance rules as the input selector; the message replaces its toast. */
const rejectImage = (file: File): string => {
  if (!IMAGE_TYPES.has(file.type)) return 'Use a PNG, JPEG, WebP or SVG image.'
  if (file.size / 1024 / 1024 > IMAGE_MAX_MB)
    return `The image must be smaller than ${IMAGE_MAX_MB} MB.`
  return ''
}

/** An SVG item image is stored as PNG, as list logos are; other types stay as picked. */
const prepareItemImage = (file: File): Promise<File> =>
  file.type === 'image/svg+xml' ? toPng(file) : Promise.resolve(file)

const rejectFile = (file: File, allowed: string[]): string => {
  const typeProblem = fileTypeProblem(file, allowed)
  if (typeProblem) return typeProblem
  if (file.size / 1024 / 1024 > FILE_MAX_MB)
    return `The file must be smaller than ${FILE_MAX_MB} MB.`
  return ''
}

const UploadField = ({
  id,
  column,
  value,
  disabled,
  submitting,
  invalid,
  describedBy,
  onCommit,
  onBlur,
}: {
  id: string
  column: Column
  value: FieldValue | undefined
  disabled?: boolean
  submitting?: boolean
  invalid: boolean
  describedBy?: string
  onCommit: (value: FieldValue) => void
  onBlur: () => void
}) => {
  const inputRef = useRef<HTMLInputElement>(null)
  const [rejection, setRejection] = useState('')
  // Atlas stores entry files under these roles and refuses other types.
  const { roleRestrictions } = useAtlasProvider()
  const isImage = column.type === ItemTypes.IMAGE
  const file = value instanceof File ? value : undefined
  const uri =
    !file && typeof value === 'string' && value ? parseIpfs(value) : ''
  const previewUrl = useObjectUrl(isImage ? file : undefined)
  const allowed = allowedExtensions(column.allowedFileTypes)
  const accept = isImage
    ? [...IMAGE_TYPES].join(',')
    : allowed.map((ext) => `.${ext}`).join(',') || undefined
  // What the app can upload; a list's policy can ask for less (one format,
  // a smaller file), and its column help says so.
  const hint = isImage
    ? `PNG, JPEG, WebP or SVG, up to ${IMAGE_MAX_MB} MB · the list's policy may ask for less`
    : allowed.length > 0
      ? `${extensionList(allowed)}, up to ${FILE_MAX_MB} MB`
      : `Up to ${FILE_MAX_MB} MB`
  const hasValue = !!file || !!uri
  // A stored value is size-checked; the user's own picked file is shown as is.
  const stored = useCheckedImage(isImage && !file ? toGatewayUrl(uri) : null)
  const image = isImage
    ? previewUrl || (stored.status === 'ready' ? stored.src : '')
    : ''
  // The picture's own size, read once it is drawn: lists ask for a least one
  // ("at least 128px X 128px").
  const [pixels, setPixels] = useState<{ src: string; text: string }>()

  // Only the latest pick commits: an earlier SVG may finish converting after it.
  const picks = useRef(0)
  const pick = async (picked: File) => {
    const current = ++picks.current
    let problem = isImage ? rejectImage(picked) : rejectFile(picked, allowed)
    let prepared = picked
    if (!problem && isImage)
      try {
        prepared = await prepareItemImage(picked)
      } catch (err) {
        problem =
          err instanceof Error
            ? err.message
            : 'This image could not be converted.'
      }
    if (!problem && isImage) problem = await pickedImageProblem(prepared)
    if (current !== picks.current) return
    problem ||= atlasUploadProblem(
      prepared,
      isImage ? Roles.CurateItemImage : Roles.CurateItemFile,
      roleRestrictions,
    )
    setRejection(problem)
    if (problem) onBlur()
    else onCommit(prepared)
  }

  const clear = () => {
    picks.current += 1
    setRejection('')
    onCommit('')
    if (inputRef.current) inputRef.current.value = ''
  }

  // A dropped file takes the same two steps a refused pick does: the field
  // is marked touched and the message shows under it.
  const drop = useFileDrop<HTMLDivElement>({
    // Why, not just that: the entry is on its way, or this column is fixed
    // for this flow and cannot be changed here.
    blocked: submitting
      ? 'The entry is being sent.'
      : disabled
        ? 'This column cannot be changed here.'
        : '',
    onFile: (dropped) => void pick(dropped),
    onRefuse: (problem) => {
      setRejection(problem)
      onBlur()
    },
  })

  return (
    <>
      <FileDropWell
        $invalid={invalid || !!rejection}
        $over={drop.over}
        $refusing={!!drop.refusal}
        $disabled={disabled}
        {...drop.handlers}
      >
        <Thumb ref={stored.ref}>
          {isImage && !file && uri && stored.status === 'failed' ? (
            <ImageNotPreviewedLabel side={56} />
          ) : image ? (
            <img
              src={image}
              alt={`${column.label} preview`}
              onLoad={({ currentTarget: { naturalWidth, naturalHeight } }) =>
                setPixels({
                  src: image,
                  text: `${integer.format(naturalWidth)} × ${integer.format(naturalHeight)} px`,
                })
              }
            />
          ) : (
            <UploadGlyph />
          )}
        </Thumb>
        <DropText>
          {drop.over ? (
            <>
              {drop.refusal || (hasValue ? DROP_REPLACE : DROP_HINT)}
              <span>{hint}</span>
            </>
          ) : file ? (
            <>
              {file.name}
              <span>
                {[
                  pixels?.src === image && pixels.text,
                  formatFileSize(file.size),
                  'uploads when you submit',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </>
          ) : uri ? (
            <>
              <FileLink href={uri} target="_blank" rel="noopener noreferrer">
                Open the uploaded file
              </FileLink>
              <span>{hint}</span>
            </>
          ) : (
            <>
              Drop a file here or choose one
              <span>{hint}</span>
            </>
          )}
        </DropText>
        {/* The label, hint and error point at the hidden input, which the
            keyboard skips: the buttons name the column and carry them. */}
        <DropActions>
          <Button
            type="button"
            $variant="secondary"
            $size="sm"
            disabled={disabled}
            aria-label={
              hasValue
                ? `Replace the file for ${column.label}`
                : `Choose a file for ${column.label}`
            }
            aria-describedby={describedBy}
            onClick={() => inputRef.current?.click()}
          >
            {hasValue ? 'Replace' : 'Choose a file'}
          </Button>
          {hasValue && (
            <Button
              type="button"
              $variant="ghost"
              $size="sm"
              disabled={disabled}
              aria-label={`Remove the file for ${column.label}`}
              aria-describedby={describedBy}
              onClick={clear}
            >
              Remove
            </Button>
          )}
        </DropActions>
        <HiddenInput
          ref={inputRef}
          id={id}
          type="file"
          accept={accept}
          disabled={disabled}
          tabIndex={-1}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          onChange={(event) => {
            const picked = event.target.files?.[0]
            event.target.value = ''
            if (picked) void pick(picked)
          }}
        />
      </FileDropWell>
      {rejection && <Problem role="alert">{rejection}</Problem>}
    </>
  )
}

/**
 * Chain picker and address as one field. The stored value is
 * "<chain>:<address>", built from the picked chain and the typed text, and
 * the chain is read back by its prefix: text the parser cannot split stays
 * in the box under the chain that was picked, and validation calls it
 * invalid, instead of the box emptying and the chain going back to Ethereum.
 * A block explorer's link, or a full CAIP-10 address, sets both halves.
 */
const RichAddressField = ({
  column,
  text,
  invalid,
  disabled,
  inputProps,
  onChange,
  onBlur,
}: {
  column: Column
  text: string
  invalid: boolean
  disabled?: boolean
  inputProps: React.InputHTMLAttributes<HTMLInputElement>
  onChange: (value: FieldValue) => void
  onBlur: () => void
}) => {
  const pickerRef = useRef<HTMLDivElement>(null)
  const chainKey = storedChainKey(text) ?? DEFAULT_CHAIN_KEY
  const address = text.startsWith(`${chainKey}:`)
    ? text.slice(chainKey.length + 1)
    : ''
  return (
    <Joined $invalid={invalid}>
      {/* The picker's panel, with its search box, is portalled to <body>:
          focus moving into it or back to the trigger has not left the
          picker, so only a blur to anywhere else marks the field. */}
      <SelectWrap
        ref={pickerRef}
        onBlur={(event) => {
          const next = event.relatedTarget
          if (
            next instanceof Element &&
            (event.currentTarget.contains(next) ||
              next.closest('.ui-select-dropdown'))
          )
            return
          onBlur()
        }}
      >
        <Select
          aria-label={`${column.label} chain`}
          value={chainKey}
          disabled={disabled}
          showSearch
          dropdownStyle={{ minWidth: 220 }}
          onChange={(next) => {
            onChange(`${typeof next === 'object' ? next.key : next}:${address}`)
            // The search box had focus and closes with the panel: focus goes
            // back to the picker, where it stays without a search box.
            pickerRef.current
              ?.querySelector<HTMLElement>('.ui-select-trigger')
              ?.focus()
          }}
        >
          {chainOptions.map((reference) => (
            <Select.Option
              key={networkIdOf(reference)}
              value={networkIdOf(reference)}
              icon={<NetworkLogo network={networkIdOf(reference)} size={18} />}
              keywords={`${reference.name} ${reference.aka ?? ''} ${reference.id}`}
            >
              {shortNetworkName(reference.name)}
            </Select.Option>
          ))}
        </Select>
      </SelectWrap>
      <JoinedInput
        {...inputProps}
        type="text"
        value={address}
        placeholder="Address or explorer link"
        spellCheck={false}
        autoComplete="off"
        autoCapitalize="none"
        onChange={(event) => {
          const text = event.target.value.trim()
          const typed = richAddressFromLink(text) ?? text
          // "eip155:100:0x…", on a chain the picker offers.
          const full = parseRichAddress(typed)
          onChange(
            full && chainOptions.includes(full.reference)
              ? typed
              : `${chainKey}:${typed}`,
          )
        }}
      />
    </Joined>
  )
}

export interface ColumnFieldProps {
  column: Column
  value: FieldValue | undefined
  error?: string
  /** Errors show once the field was touched (or the form was submitted). */
  showError: boolean
  disabled?: boolean
  /**
   * The entry is being sent. It is part of `disabled`; apart from it, an
   * upload can say which of the two blockers is holding a dropped file.
   */
  submitting?: boolean
  onChange: (value: FieldValue) => void
  onBlur: () => void
  /**
   * A value set in one step (a picked or removed file): marks the field
   * touched and validates the new value, not the one before it.
   */
  onCommit: (value: FieldValue) => void
  /** What is known about the value (its contract, a duplicate), under it. */
  notes?: React.ReactNode
}

export const ColumnField = ({
  column,
  value,
  error,
  showError,
  disabled,
  submitting,
  onChange,
  onBlur,
  onCommit,
  notes,
}: ColumnFieldProps) => {
  const id = useId()
  const helpId = `${id}-help`
  const errorId = `${id}-error`
  const required = isRequired(column)
  const description = column.description ? asSentence(column.description) : ''
  const invalid = showError && !!error
  const describedBy =
    [invalid ? errorId : '', description ? helpId : '']
      .filter(Boolean)
      .join(' ') || undefined
  const text = typeof value === 'string' ? value : ''
  const { type } = column
  const isBoolean = type === ItemTypes.BOOLEAN

  const shared = {
    id,
    disabled,
    onBlur,
    'aria-invalid': invalid || undefined,
    'aria-describedby': describedBy,
    'aria-required': required || undefined,
  }

  let control: React.ReactNode
  if (isBoolean)
    control = (
      // The app's lit Switch (a button). The row's onBlur marks the field
      // touched when focus leaves it, as the checkbox's own onBlur did.
      <SwitchRow htmlFor={id} onBlur={onBlur}>
        <span aria-hidden>{text === 'true' ? 'Yes' : 'No'}</span>
        <Switch
          id={id}
          disabled={disabled}
          aria-invalid={shared['aria-invalid']}
          aria-describedby={describedBy}
          checked={text === 'true'}
          onChange={(checked) => onChange(String(checked))}
        />
      </SwitchRow>
    )
  else if (type === ItemTypes.LONG_TEXT)
    control = (
      <TextArea
        {...shared}
        rows={4}
        value={text}
        onChange={(event) => onChange(event.target.value)}
      />
    )
  else if (type === ItemTypes.ADDRESS || type === ItemTypes.GTCR_ADDRESS)
    control = (
      <MonoInput
        {...shared}
        type="text"
        value={text}
        placeholder="0x…"
        spellCheck={false}
        autoComplete="off"
        autoCapitalize="none"
        onChange={(event) => onChange(event.target.value.trim())}
      />
    )
  else if (type === ItemTypes.RICH_ADDRESS)
    control = (
      <RichAddressField
        column={column}
        text={text}
        invalid={invalid}
        disabled={disabled}
        inputProps={shared}
        onChange={onChange}
        onBlur={onBlur}
      />
    )
  else if (type === ItemTypes.IMAGE || type === ItemTypes.FILE)
    control = (
      <UploadField
        id={id}
        column={column}
        value={value}
        disabled={disabled}
        submitting={submitting}
        invalid={invalid}
        describedBy={describedBy}
        onCommit={onCommit}
        onBlur={onBlur}
      />
    )
  else {
    const numeric =
      type === ItemTypes.NUMBER || type === ItemTypes.TWITTER_USER_ID
    const isLink = type === ItemTypes.LINK
    control = (
      <Input
        {...shared}
        type={isLink ? 'url' : 'text'}
        inputMode={numeric ? 'decimal' : undefined}
        placeholder={isLink ? 'https://' : undefined}
        value={text}
        onChange={(event) => onChange(event.target.value)}
        onBlur={() => {
          // "example.org" becomes "https://example.org", and a decimal typed
          // with a comma ("0,5", from a keypad with no dot) reads "0.5"; then
          // it validates.
          const next = isLink
            ? withWebScheme(text)
            : type === ItemTypes.NUMBER
              ? normalizeDecimalInput(text)
              : text
          if (next !== text) onCommit(next)
          else onBlur()
        }}
      />
    )
  }

  return (
    <Shell data-field>
      <LabelRow>
        <FieldLabel htmlFor={id}>{column.label}</FieldLabel>
        {!required && !isBoolean && <Optional>Optional</Optional>}
      </LabelRow>
      {description && <Hint id={helpId}>{description}</Hint>}
      <Control $short={type === ItemTypes.NUMBER}>{control}</Control>
      {invalid && <Problem id={errorId}>{error}</Problem>}
      {notes && <Notes>{notes}</Notes>}
    </Shell>
  )
}

export default ColumnField
