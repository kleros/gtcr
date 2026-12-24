import React, { useState } from 'react'
import styled from 'styled-components'
import { PRIVATE_CLASS } from 'utils/analytics-privacy'
import { isSafeNavigationUrl } from 'utils/url-validation'
import { buttonReset } from 'styles/button-reset'
import ExternalLinkWarning from './external-link-warning'

/** Its words may be the name of someone's file. */
const LinkButton = styled.button.attrs({ className: PRIVATE_CLASS })`
  ${buttonReset}
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--color-primary);
  overflow-wrap: anywhere;
  text-align: left;

  &:hover {
    color: var(--color-primary-hover);
  }

  &:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 2px;
  }
`

const UnverifiedText = styled.span`
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  color: var(--color-muted);
  overflow-wrap: anywhere;
  user-select: text;
`

/** Long enough to recognise a value; anyone can store megabytes of text as a link. */
const SHOWN_CHARS = 120
const EXPANDED_CHARS = 10_000
const clip = (text: string, max: number) =>
  text.length > max ? `${text.slice(0, max)}…` : text

interface UnverifiedLinkProps {
  /** A stored reference that `storedFileUrl` did not accept. */
  value?: unknown
  children?: React.ReactNode
}

/** A stored link not on the IPFS gateway: https opens through the external-link warning, anything else is text. */
const UnverifiedLink = ({ value, children }: UnverifiedLinkProps) => {
  const [warningVisible, setWarningVisible] = useState(false)
  const [expandedValue, setExpandedValue] = useState<unknown>(null)
  if (typeof value !== 'string' || !/\S/.test(value)) return null

  if (!isSafeNavigationUrl(value)) {
    const expanded = expandedValue === value
    return (
      <UnverifiedText>
        {children}
        <span>{`(Link could not be verified: ${clip(value.trim(), expanded ? EXPANDED_CHARS : SHOWN_CHARS)})`}</span>
        {!expanded && value.trim().length > SHOWN_CHARS && (
          <LinkButton
            type="button"
            onClick={(event) => {
              event.stopPropagation()
              setExpandedValue(value)
            }}
          >
            Show full link
          </LinkButton>
        )}
        <LinkButton
          type="button"
          onClick={(event) => {
            event.stopPropagation()
            Promise.resolve()
              .then(() => navigator.clipboard.writeText(value))
              .catch(() => {})
          }}
        >
          Copy link
        </LinkButton>
      </UnverifiedText>
    )
  }

  const url = new URL(value.trim()).href
  return (
    <>
      <LinkButton
        type="button"
        onClick={(event) => {
          event.stopPropagation()
          setWarningVisible(true)
        }}
      >
        {children}
      </LinkButton>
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
            window.open(url, '_blank', 'noopener,noreferrer')
          }}
          onCancel={() => setWarningVisible(false)}
        />
      </span>
    </>
  )
}

export default UnverifiedLink
