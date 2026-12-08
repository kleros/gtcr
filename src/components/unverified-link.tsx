import React, { useState } from 'react'
import styled from 'styled-components'
import { isSafeNavigationUrl } from 'utils/url-validation'
import { buttonReset } from 'styles/button-reset'
import ExternalLinkWarning from './external-link-warning'

const LinkButton = styled.button`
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
const shorten = (text: string) =>
  text.length > SHOWN_CHARS ? `${text.slice(0, SHOWN_CHARS)}…` : text

interface UnverifiedLinkProps {
  /** A stored reference that `storedFileUrl` did not accept. */
  value?: string | null
  children: React.ReactNode
}

/** A stored link not on the IPFS gateway: https opens through the external-link warning, anything else is text. */
const UnverifiedLink = ({ value, children }: UnverifiedLinkProps) => {
  const [warningVisible, setWarningVisible] = useState(false)
  const raw = value?.trim()
  if (!raw) return null

  if (!isSafeNavigationUrl(raw))
    return (
      <UnverifiedText>
        {children}
        <span>{`(Link could not be verified: ${shorten(raw)})`}</span>
      </UnverifiedText>
    )

  const url = new URL(raw).href
  return (
    <>
      <LinkButton
        type="button"
        title={shorten(url)}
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
