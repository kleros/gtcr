import React, { useState } from 'react'
import styled from 'styled-components'
import { ItemTypes } from '@kleros/gtcr-encoder'
import { parseIpfs } from 'utils/ipfs-parse'
import { toGatewayUrl } from 'utils/image-guard'
import { useCheckedImage } from 'hooks/use-checked-image'
import {
  ImageNotPreviewedCard,
  ImageNotPreviewedLabel,
} from 'components/image-not-previewed'
import { isSafeNavigationUrl } from 'utils/url-validation'
import { useAttachment } from 'hooks/use-attachment'
import { buttonReset } from 'styles/button-reset'
import { CurateIcon } from 'components/curate/icons'
import { SkeletonBlock, Small } from 'components/curate/primitives'
import GTCRAddress from './gtcr-address'
import RichAddress from './rich-address'
import ETHAddress from './eth-address'
import LongText from './long-text'
import FileDisplay from './file-display'
import TruncatedLink from './truncated-link'
import UnverifiedLink from './unverified-link'
import ExternalLinkWarning from './external-link-warning'
import { displayableValue } from 'utils/display-value'

/*
 * Renders one entry field by its MetaEvidence type. Addresses are mono with
 * copy and explorer, links name their domain, images sit in a rounded frame
 * that zooms on hover, long text fades out behind an expander. Empty values
 * show a faint placeholder; nothing is substituted for data the entry does
 * not have.
 */

const Plain = styled.span`
  overflow-wrap: anywhere;
`

const Num = styled.span`
  font-family: var(--font-figure);
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.01em;
`

const Flag = styled.span<{ $on: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: ${({ $on }) => ($on ? 'var(--color-text)' : 'var(--color-muted)')};
  font-weight: 500;

  svg {
    color: ${({ $on }) =>
      $on ? 'var(--status-registered)' : 'var(--color-faint)'};
  }
`

/* Inline, so on a long wrapping URL the arrow follows the last word. */
const StyledLink = styled.a`
  && {
    /* Taller to press than to read; the line keeps its height. */
    padding-block: 3px;
    color: var(--color-primary);
    text-decoration: underline;
    text-decoration-color: transparent;
    text-underline-offset: 3px;
    overflow-wrap: anywhere;
    transition:
      color var(--motion),
      text-decoration-color var(--motion);
  }

  > svg {
    display: inline-block;
    margin-left: 4px;
    vertical-align: -1px;
    opacity: 0.7;
    transition: transform 240ms var(--ease-out);
  }

  &&:hover {
    color: var(--color-primary-hover);
    text-decoration-color: currentColor;
  }

  &:hover > svg {
    transform: translate(1px, -1px);
  }
`

/* ---------- Images ---------- */

const ImageFrame = styled.span`
  position: relative;
  display: inline-block;
  flex: 0 0 auto;
  width: 100px;
  height: 100px;
  overflow: hidden;
  vertical-align: middle;
  border-radius: var(--radius);
  background: var(--color-raised);
  box-shadow:
    inset 0 0 0 1px var(--glass-border),
    inset 0 1px 0 var(--glass-highlight);
  isolation: isolate;

  img {
    display: block;
    width: 100%;
    height: 100%;
    padding: 6px;
    object-fit: contain;
    opacity: 0;
    transition:
      opacity 360ms var(--ease-out),
      transform 520ms var(--ease-out);
  }

  img[data-loaded='true'] {
    opacity: 1;
  }

  &:hover img {
    transform: scale(1.08);
  }

  > [data-skeleton] {
    position: absolute;
    inset: 0;
    border-radius: inherit;
  }
`

/* The expand mark that fades in over an image that opens in the viewer. */
const Expand = styled.span`
  position: absolute;
  top: 6px;
  right: 6px;
  z-index: 1;
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: var(--radius-pill);
  background: color-mix(in srgb, var(--color-bg) 72%, transparent);
  box-shadow: inset 0 0 0 1px var(--glass-border);
  color: var(--color-text);
  opacity: 0;
  transform: scale(0.85);
  transition:
    opacity var(--motion),
    transform 240ms var(--ease-out);
`

const ImageLinkButton = styled.button`
  ${buttonReset}
  display: inline-flex;
  vertical-align: middle;
  border-radius: var(--radius);
  cursor: zoom-in;

  &:hover ${Expand}, &:focus-visible ${Expand} {
    opacity: 1;
    transform: none;
  }

  &:hover ${ImageFrame} {
    box-shadow:
      inset 0 0 0 1px var(--color-border-strong),
      inset 0 1px 0 var(--glass-highlight);
  }
`

const ExpandIcon = () => (
  <svg
    width="12"
    height="12"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    aria-hidden="true"
  >
    <path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7" />
  </svg>
)

interface ImageWithLoadingProps {
  src: string
  /** The value as stored, opened from the not-previewed card. */
  value: string
  alt: string
  linkImage?: boolean | null
  /** In a list row that is itself a link: a label, never a second link. */
  compact?: boolean
}

const NotPreviewedCard = styled(ImageNotPreviewedCard)`
  width: 100px;
  min-height: 100px;
  padding: 6px;
  vertical-align: middle;
`

const ImageWithLoading = ({
  src,
  value,
  alt,
  linkImage,
  compact,
}: ImageWithLoadingProps) => {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const openAttachment = useAttachment()
  const image = useCheckedImage(toGatewayUrl(src))

  if (error || image.status === 'failed')
    return compact ? (
      <ImageFrame>
        <ImageNotPreviewedLabel side={100} />
      </ImageFrame>
    ) : (
      <NotPreviewedCard value={value} />
    )

  const content = (
    <ImageFrame ref={image.ref}>
      {loading && (
        <SkeletonBlock data-skeleton $width="100px" $height="100px" />
      )}
      {image.status === 'ready' && (
        <img
          src={image.src}
          alt={alt}
          data-loaded={!loading}
          onLoad={() => setLoading(false)}
          onError={() => {
            setLoading(false)
            setError(true)
          }}
        />
      )}
      {linkImage && !loading && (
        <Expand aria-hidden>
          <ExpandIcon />
        </Expand>
      )}
    </ImageFrame>
  )

  if (linkImage)
    return (
      <ImageLinkButton
        type="button"
        aria-label="Open image"
        onClick={(event) => {
          event.stopPropagation()
          openAttachment(src)
        }}
      >
        {content}
      </ImageLinkButton>
    )

  return content
}

const protocolRegex = /:\/\//

/**
 * A link field shown in full (on an entry page). Like every link from list
 * data it opens behind the external-link warning, which shows the host the
 * browser will really open: the text can say one site and lead to another.
 * A middle click asks too; only a plain left click used to.
 */
export const WarnedLink = ({
  url,
  children,
}: {
  url: string
  children: React.ReactNode
}) => {
  const [warningVisible, setWarningVisible] = useState(false)
  const warn = (event: React.MouseEvent) => {
    event.preventDefault()
    event.stopPropagation()
    setWarningVisible(true)
  }
  return (
    <>
      <StyledLink
        href={url}
        target="_blank"
        rel="noopener noreferrer nofollow ugc"
        onClick={warn}
        onAuxClick={(event) => {
          if (event.button === 1) warn(event)
        }}
      >
        {children}
      </StyledLink>
      {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- not a control: it only stops the dialog's clicks from bubbling */}
      <span
        style={{ display: 'contents' }}
        onClick={(event) => event.stopPropagation()}
      >
        <ExternalLinkWarning
          visible={warningVisible}
          url={url}
          onConfirm={() => {
            setWarningVisible(false)
            if (isSafeNavigationUrl(url))
              window.open(url, '_blank', 'noopener,noreferrer')
          }}
          onCancel={() => setWarningVisible(false)}
        />
      </span>
    </>
  )
}

interface DisplaySelectorProps {
  type: string
  value?: string | number | boolean | null
  linkImage?: boolean | null
  allowedFileTypes?: string | null
  truncateLinks?: boolean
  /** An entry's own page: the address in full, with its network's name. */
  wholeAddress?: boolean
  /** A table with room to spare: the address in full, on its one line. */
  lineAddress?: boolean
  disabled?: boolean
}

const DisplaySelector = ({
  type,
  value: rawValue = null,
  linkImage = null,
  allowedFileTypes = null,
  truncateLinks = false,
  wholeAddress = false,
  lineAddress = false,
  disabled = false,
}: DisplaySelectorProps) => {
  const value = displayableValue(rawValue) ?? null
  switch (type) {
    case ItemTypes.GTCR_ADDRESS:
      return value ? (
        <GTCRAddress address={String(value)} disabled={disabled} />
      ) : (
        <Small $faint>No address</Small>
      )
    case ItemTypes.ADDRESS:
      return value ? (
        <ETHAddress
          address={String(value)}
          whole={wholeAddress}
          line={lineAddress}
        />
      ) : (
        <Small $faint>No address</Small>
      )
    case ItemTypes.RICH_ADDRESS:
      return value ? (
        <RichAddress
          crude={String(value)}
          whole={wholeAddress}
          line={lineAddress}
        />
      ) : (
        <Small $faint>No address</Small>
      )
    case ItemTypes.TEXT:
      return <Plain>{value}</Plain>
    case ItemTypes.NUMBER:
      return value === null || value === undefined ? (
        <Small $faint>No value</Small>
      ) : (
        <Num>{String(value)}</Num>
      )
    case ItemTypes.BOOLEAN: {
      const on = String(value) === 'true'
      return (
        <Flag $on={on}>
          <CurateIcon name={on ? 'check' : 'close'} size={14} />
          {on ? 'Yes' : 'No'}
        </Flag>
      )
    }
    case ItemTypes.LONG_TEXT:
      return (
        <LongText
          value={value ? String(value) : null}
          compact={truncateLinks}
        />
      )
    case ItemTypes.FILE:
      return (
        <FileDisplay
          value={value ? String(value) : null}
          allowedFileTypes={allowedFileTypes}
        />
      )
    case ItemTypes.IMAGE:
      return value ? (
        <ImageWithLoading
          src={parseIpfs(String(value))}
          value={String(value)}
          alt=""
          linkImage={linkImage}
          compact={truncateLinks}
        />
      ) : (
        <Small $faint>No image</Small>
      )
    case ItemTypes.LINK: {
      if (!value) return <Small $faint>No link</Small>
      const fullUrl = protocolRegex.test(String(value))
        ? String(value)
        : `https://${value}`
      if (!isSafeNavigationUrl(fullUrl))
        return <UnverifiedLink value={fullUrl} />
      if (truncateLinks) return <TruncatedLink url={fullUrl} />
      return (
        <WarnedLink url={fullUrl}>
          {value}
          <CurateIcon name="external" size={12} />
        </WarnedLink>
      )
    }
    default:
      return <Small $faint>Unsupported field type: {type}</Small>
  }
}

export default React.memo(DisplaySelector)
