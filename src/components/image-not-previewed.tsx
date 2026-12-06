import React from 'react'
import styled from 'styled-components'
import { storedFileUrl } from 'utils/ipfs-parse'
import { isSafeNavigationUrl } from 'utils/url-validation'
import UnverifiedLink from './unverified-link'

/*
 * In place of a stored item image or list logo the size check refused or the
 * browser could not decode. A curated image must stay reachable: a hidden one
 * could get a valid entry removed.
 */

export const NOT_PREVIEWED = 'Image not previewed'
export const NOT_PREVIEWED_HINT =
  'Image not previewed, open the item to view it'

/** Longest stored value shown as text: a data: value can be megabytes. */
const SHOWN_CHARS = 120

const shortened = (text: string) =>
  text.length > SHOWN_CHARS ? `${text.slice(0, SHOWN_CHARS)}…` : text

/** A stored image value counts as known when it is non-empty text. */
export const isKnownImage = (value: unknown): value is string =>
  typeof value === 'string' && !!value.trim()

const Frame = ({
  size = 20,
  off = false,
}: {
  size?: number
  off?: boolean
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    aria-hidden="true"
    focusable="false"
  >
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <circle cx="9" cy="10" r="1.5" />
    <path d="m21 16-5-5-8 8" />
    {off && <path d="M3 3l18 18" />}
  </svg>
)

const Card = styled.span`
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  box-sizing: border-box;
  min-width: 0;
  max-width: 100%;
  padding: 8px;
  border: 1px dashed var(--glass-border);
  border-radius: var(--radius);
  background: var(--color-raised);
  color: var(--color-muted);
  font-size: var(--fs-small);
  line-height: 1.25;
  text-align: center;
  overflow-wrap: anywhere;

  a {
    color: var(--color-primary);
  }

  a:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 2px;
  }
`

const Raw = styled.span`
  font-family: var(--font-mono);
  user-select: text;
`

/**
 * Detail views: an image icon, "Image not previewed here" and a way to open
 * it. Gateway URLs are a plain new-tab link (a separate origin), other https
 * hosts go through the external-link warning, anything else is text.
 */
export const ImageNotPreviewedCard = ({
  value,
  className,
  style,
}: {
  value: string
  className?: string
  style?: React.CSSProperties
}) => {
  const gateway = storedFileUrl(value)
  const raw = value.trim()
  let open: React.ReactNode
  if (gateway)
    open = (
      <a href={gateway} target="_blank" rel="noopener noreferrer">
        Open in a new tab
      </a>
    )
  else if (isSafeNavigationUrl(raw))
    open = <UnverifiedLink value={raw}>Open in a new tab</UnverifiedLink>
  else open = <Raw>{shortened(raw)}</Raw>
  return (
    <Card className={className} style={style} data-image-not-previewed>
      <Frame />
      <span>Image not previewed here</span>
      {open}
    </Card>
  )
}

const Label = styled.span`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  padding: 4px;
  box-sizing: border-box;
  color: var(--color-muted);
  font-size: var(--fs-small);
  line-height: 1.2;
  text-align: center;
`

/** Slots narrower than this show the icon instead of the words. */
export const LABEL_MIN_SIDE = 64

/**
 * Lists and cards that are already a link: words, or in a small slot an
 * image-off icon carrying them. Never a link of its own.
 */
export const ImageNotPreviewedLabel = ({
  side,
  className,
}: {
  /** The slot's width in px, when known. */
  side?: number
  className?: string
}) =>
  side !== undefined && side < LABEL_MIN_SIDE ? (
    <Label
      className={className}
      role="img"
      aria-label={NOT_PREVIEWED_HINT}
      title={NOT_PREVIEWED_HINT}
      data-image-not-previewed
    >
      <Frame off size={Math.max(12, Math.round(side * 0.5))} />
    </Label>
  ) : (
    <Label
      className={className}
      title={NOT_PREVIEWED_HINT}
      data-image-not-previewed
    >
      {NOT_PREVIEWED}
    </Label>
  )
