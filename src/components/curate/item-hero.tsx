import React from 'react'
import styled from 'styled-components'
import { Link } from 'react-router-dom'
import { useAttachment } from 'hooks/use-attachment'
import { storedFileUrl } from 'utils/ipfs-parse'
import UnverifiedLink from 'components/unverified-link'
import ChainLogo from 'components/chain-logo'
import { NETWORKS_INFO } from 'config/networks'
import { CurateIcon } from './icons'
import { Button, SkeletonBlock, Surface, VisuallyHidden } from './primitives'

/*
 * The entry page's hero, one layout for the Standard and the Stake page so
 * the two cannot drift apart.
 *
 * Two independent columns. On the left everything there is to judge, in
 * reading order: the entry's name, one line of status and facts, every
 * field it has (its picture beside them), then what a machine can check
 * about it. On the right everything there is to do about it: the page's one
 * clock, the action with its amount, and the policy the entry is judged by.
 * They share no rows, so neither column opens a hole in the other.
 *
 * At 1000px and below both columns dissolve (display: contents) and one
 * order sets the sequence: name, clock, picture, fields, checks, action,
 * policy. The fixed bottom bar carries the action there until the hero's
 * own copy of it scrolls into view.
 */

const CrumbRow = styled.nav`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
  color: var(--color-faint);
  font-size: var(--fs-small);
  line-height: 24px;

  a {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    min-width: 0;
    color: var(--color-muted);
    text-decoration: none;
    transition: color var(--motion);
  }

  a:hover {
    color: var(--color-text);
  }

  span[aria-current] {
    color: var(--color-text);
  }
`

/**
 * Where the entry sits: its list, with the chain the list lives on, then
 * what one entry of it is called. The chain's mark belongs to the list's
 * name: beside the entry's own it read as the chain the entry is about,
 * which its address names for itself. A page whose title says the rest (the
 * submit form) shows the list alone.
 */
export const EntryCrumbs = ({
  listHref,
  listTitle,
  chainId,
  entryName,
}: {
  listHref: string
  listTitle?: string
  chainId?: number | null
  entryName?: string
}) => {
  const chain = chainId
    ? NETWORKS_INFO[chainId as keyof typeof NETWORKS_INFO]?.name
    : undefined
  return (
    <CrumbRow aria-label="Breadcrumb">
      <Link to={listHref} title={chain ? `A list on ${chain}` : undefined}>
        {chainId ? (
          <ChainLogo chainId={chainId} size={16} />
        ) : (
          <CurateIcon name="registry" size={14} />
        )}
        {listTitle || 'List'}
        {chain && <VisuallyHidden> on {chain}</VisuallyHidden>}
      </Link>
      {entryName && (
        <>
          <span aria-hidden>/</span>
          <span aria-current="page">{entryName}</span>
        </>
      )}
    </CrumbRow>
  )
}

const HeroBox = styled(Surface)`
  display: grid;
  grid-template-columns: minmax(0, 1fr) 360px;
  align-items: start;
  margin-top: 12px;

  @media (max-width: 1000px) {
    display: flex;
    flex-direction: column;
    align-items: stretch;
  }
`

export const Hero = ({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) => (
  <HeroBox
    as="section"
    // The floating action bar waits for the reader to reach its end.
    data-entry-hero
    $padding="none"
    aria-label={label}
  >
    {children}
  </HeroBox>
)

export const HeroLeft = styled.div`
  display: flex;
  flex-direction: column;
  min-width: 0;

  @media (max-width: 1000px) {
    display: contents;
  }
`

/* 24px at the sides leaves the action its 312px measure. Its top padding
   sets the clock's label level with the name beside it. It scrolls with the
   hero; once the action is off screen the bottom bar carries it
   (item-standard-action-bar.tsx). */
export const HeroAside = styled.div`
  display: flex;
  flex-direction: column;
  gap: 24px;
  min-width: 0;
  padding: 32px 28px 28px 20px;

  @media (max-width: 1000px) {
    display: contents;
  }
`

export const HeroMain = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  padding: 28px 32px 20px;

  @media (max-width: 1000px) {
    order: 1;
  }

  @media (max-width: 720px) {
    padding: 20px 18px 16px;
  }
`

/** The clock's place. */
export const HeroSide = styled.div`
  min-width: 0;

  @media (max-width: 1000px) {
    order: 2;
    margin: 0 32px 24px;
  }

  @media (max-width: 720px) {
    margin: 0 18px 20px;
  }
`

/* The entry's one picture where the hero stacks: between the clock and the
   fields it belongs to. Beside the fields, the panel draws it itself. */
export const HeroPicture = styled.div`
  min-width: 0;

  @media (max-width: 1000px) {
    order: 3;
    padding: 0 32px 24px;
  }

  @media (max-width: 720px) {
    padding: 0 18px 20px;
  }
`

/** Everything the entry says, then what was checked about it. */
export const HeroFields = styled.div`
  display: flex;
  flex-direction: column;
  gap: 20px;
  min-width: 0;
  padding: 0 32px 24px;

  @media (max-width: 1000px) {
    order: 4;
  }

  @media (max-width: 720px) {
    padding: 0 18px 20px;
  }
`

/* Where the action card renders itself (ItemStatusCard portals into it),
   bare, as part of the hero rather than a panel inside it. Empty while
   there is nothing to do (in court, the case panel holds the actions), and
   then it takes no room. */
export const HeroAction = styled.div`
  min-width: 0;

  &:empty {
    display: none;
  }

  @media (max-width: 1000px) {
    order: 5;
    margin: 0 32px 16px;
    padding-top: 24px;
    border-top: 1px solid var(--glass-border);
  }

  @media (max-width: 720px) {
    margin: 0 18px 12px;
    padding-top: 20px;
  }
`

export const HeroPolicy = styled.div`
  min-width: 0;

  &:empty {
    display: none;
  }

  @media (max-width: 1000px) {
    order: 6;
    margin: 0 32px 28px;
  }

  @media (max-width: 720px) {
    margin: 0 18px 20px;
  }
`

export const Title = styled.h1<{ $size: 'lg' | 'md' | 'sm' }>`
  margin: 0;
  min-width: 0;
  color: var(--color-text);
  font-family: var(--font-display);
  font-size: ${({ $size }) =>
    $size === 'lg'
      ? 'clamp(28px, 1vw + 20px, 34px)'
      : $size === 'md'
        ? 'clamp(24px, 0.6vw + 18px, 28px)'
        : 'clamp(19px, 0.4vw + 15px, 22px)'};
  line-height: 1.14;
  font-weight: 500;
  letter-spacing: -0.03em;
  overflow-wrap: anywhere;
  text-wrap: balance;

  a {
    color: inherit;
  }
`

/** The size the title is set at, so long identifiers stay readable. */
export const titleSize = (text: string): 'lg' | 'md' | 'sm' =>
  text.length > 90 ? 'sm' : text.length > 40 ? 'md' : 'lg'

/** The status, then the facts that go with it, on one line where they fit. */
export const StatusRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px 16px;
  min-height: 24px;
`

/** The clock before it is read, at the clock's own height. */
export const ClockSkeleton = () => (
  <SkeletonBlock
    $height="122px"
    aria-label="Loading the entry’s clock"
    role="img"
  />
)

/**
 * The policy the entry is judged by, under the action it decides. A policy
 * this app cannot show opens where it is, marked as unverified.
 */
export const HeroPolicyButton = ({
  fileURI,
  children,
}: {
  fileURI?: string | null
  /** When it took effect ("· updated 3 months ago"). */
  children?: React.ReactNode
}) => {
  const openAttachment = useAttachment()
  if (!fileURI) return null
  const href = storedFileUrl(fileURI)
  if (!href)
    return <UnverifiedLink value={fileURI}>Listing policy</UnverifiedLink>
  return (
    <Button
      type="button"
      $variant="secondary"
      $block
      onClick={() => openAttachment(href, true)}
    >
      <CurateIcon name="policy" size={16} />
      <span>
        Listing policy
        {children}
      </span>
    </Button>
  )
}
