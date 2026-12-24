import React, { useState } from 'react'
import styled, { keyframes } from 'styled-components'
import { parseIpfs, storedFileUrl } from 'utils/ipfs-parse'
import { toGatewayUrl } from 'utils/image-guard'
import { useCheckedImage } from 'hooks/use-checked-image'
import UnverifiedLink from 'components/unverified-link'
import {
  ImageNotPreviewedCard,
  isKnownImage,
} from 'components/image-not-previewed'
import PolicyUpdatedBadge from 'components/policy-updated-badge'
import { inkPlate, useLogoInk } from 'components/curate/logo-ink'
import { getAddressPage } from 'utils/network-utils'
import {
  Button,
  ButtonAnchor,
  ButtonLink,
  ChainLabel,
  Label,
  SkeletonBlock,
  Surface,
  truncateMiddle,
  VisuallyHidden,
} from './primitives'
import { CurateIcon } from './icons'
import { TrustTag } from './verified-badge'
import { KindTag } from './stake-tag'
import { ListUse } from './list-use'
import { AddressWrap, CopyValue } from './chrome-address'
import { Explainer, type ExplainerStep } from './explainer'
import { quietLink, quietToggle } from './quiet-link'

/*
 * A list's header, for both kinds: what the list is, the one thing to do on
 * it with its exact deposit, and where its rules are. It stays short, since
 * most people come for the entries under it: the counts are the tabs below
 * (view-tabs.tsx), where each one opens what it counts, so nothing here
 * repeats them. What is left to say is two or three facts in a line. The
 * parameters and the explainer open under it when asked for.
 *
 * The list's address links to the explorer, with a copy beside it. Under the
 * action there is a place for a control only the list's governor sees
 * (`governance`): the page passes it, and it draws nothing for anyone else.
 */

const integer = new Intl.NumberFormat('en-US')

/*
 * Wide: the logo, the names and what the list is, and the action at the
 * right. Narrow: the names beside the logo, then the rest across the page.
 */
const Top = styled.div`
  display: grid;
  grid-template:
    'logo names action' auto
    'logo about action' 1fr / auto minmax(0, 1fr) auto;
  gap: 10px 18px;

  @media (max-width: 960px) {
    grid-template:
      'logo names' auto
      'about about' auto
      'action action' auto / auto minmax(0, 1fr);
    gap: 14px;
  }
`

/* The list's logo is an <img>, never a CSS url(): logoURI comes from
   MetaEvidence that any list creator controls. */
const Logo = styled.span`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 56px;
  height: 56px;
  overflow: hidden;
  border: 1px solid var(--glass-border);
  border-radius: 16px;
  background: var(--color-raised);
  color: var(--color-faint);

  img {
    display: block;
    width: 78%;
    height: 78%;
    object-fit: contain;
  }

  /* A logo whose ink is lost on the tile (a black mark in a dark theme). */
  ${inkPlate}

  @media (max-width: 520px) {
    width: 48px;
    height: 48px;
    border-radius: 14px;
  }
`

const late = keyframes`
  from { opacity: 0; }
`

/* A logo on its way: the icon comes only when it is slow. */
const Fallback = styled.span`
  display: inline-flex;

  &[data-waiting] {
    animation: ${late} 240ms ease 1200ms both;
  }
`

const LogoCard = styled(ImageNotPreviewedCard)`
  flex: 0 0 auto;
  width: 150px;
  min-height: 56px;
`

const LogoMark = ({ value }: { value?: string | null }) => {
  const image = useCheckedImage(
    toGatewayUrl(isKnownImage(value) ? parseIpfs(value) : null),
  )
  const checked = image.status === 'ready' ? image.src : null
  const ink = useLogoInk(checked)
  if (isKnownImage(value) && (image.status === 'failed' || ink.failed))
    return <LogoCard value={value} />
  return (
    <Logo
      aria-hidden
      ref={image.ref}
      {...(checked && !ink.failed ? ink.plate : {})}
    >
      {checked && !ink.failed ? (
        <img key={ink.key} src={checked} alt="" {...ink.img} />
      ) : (
        <Fallback data-waiting={isKnownImage(value) || undefined}>
          <CurateIcon name="registry" size={24} />
        </Fallback>
      )}
    </Logo>
  )
}

const LogoPlace = styled.div`
  grid-area: logo;
`

const Names = styled.div`
  grid-area: names;
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
`

const Title = styled.h1`
  margin: 0;
  color: var(--color-text);
  font-family: var(--font-display);
  font-size: 32px;
  line-height: 36px;
  font-weight: 500;
  letter-spacing: -0.03em;
  overflow-wrap: anywhere;

  @media (max-width: 720px) {
    font-size: 26px;
    line-height: 30px;
  }
`

const Marks = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 14px;
`

/* The trust mark arrives with its data: it fades in rather than popping. */
const fadeIn = keyframes`
  from { opacity: 0; }
  to { opacity: 1; }
`

const TrustSlot = styled.span`
  display: inline-flex;
  animation: ${fadeIn} 240ms var(--ease-out, ease-out) both;

  @media (prefers-reduced-motion: reduce) {
    animation: none;
  }
`

/*
 * The list's address, after its chips; on a phone it takes a line of its own,
 * in line with the name above it.
 */
const ContractLine = styled.span`
  display: inline-flex;
  min-width: 0;

  @media (max-width: 560px) {
    flex: 1 0 100%;
    margin: -2px 0 -4px -4px;
  }
`

const Address = styled.span`
  padding: 0 4px;
  color: var(--color-muted);
  font-family: var(--font-mono);
  font-size: 12px;
  line-height: 24px;
`

/*
 * The list's own address opens it on the chain's explorer. Its arrow is
 * shown at rest, unlike the arrow of an address in a dense cell, because
 * this one stands alone in the identity row and has to read as a link at a
 * glance; hover and keyboard focus both brighten the address and nudge the
 * arrow out, the way it leaves the app. The copy beside it keeps its room
 * and fades in, so the chips never reflow under the pointer. A screen
 * reader hears what the hex is and that it opens a new tab, from hidden
 * text around the visible address, so the name still holds what is seen.
 */
const ContractLink = styled.a`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 24px;
  padding: 0 4px;
  color: var(--color-muted);
  font-family: var(--font-mono);
  font-size: 12px;
  line-height: 24px;
  text-decoration: none;
  white-space: nowrap;
  transition: color var(--motion);

  svg {
    flex: 0 0 auto;
    opacity: 0.7;
    transition:
      opacity var(--motion),
      color var(--motion),
      transform 240ms var(--ease-out);
  }

  &:hover,
  &:focus-visible {
    color: var(--color-text);
  }

  &:hover svg,
  &:focus-visible svg {
    opacity: 1;
    color: var(--color-primary);
    transform: translate(1px, -1px);
  }

  @media (prefers-reduced-motion: reduce) {
    &:hover svg,
    &:focus-visible svg {
      transform: none;
    }
  }
`

const Description = styled.div`
  grid-area: about;
  max-width: 72ch;
  color: var(--color-muted);
  font-size: var(--fs-body);
  line-height: var(--lh-body);
  text-wrap: pretty;

  > p {
    margin-top: 8px;
  }
`

const Action = styled.div`
  grid-area: action;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
  max-width: 440px;
  margin-left: 14px;

  @media (max-width: 960px) {
    align-items: stretch;
    max-width: none;
    margin-left: 0;
  }
`

const Buttons = styled.div`
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;

  @media (max-width: 960px) {
    justify-content: flex-start;
  }

  @media (max-width: 560px) {
    > * {
      flex: 1 1 auto;
      padding: 0 16px;
    }
  }

  @media (max-width: 359px) {
    gap: 6px;

    > * {
      padding: 0 11px;
    }
  }
`

/* Full on-primary ink: any fade drops the amount under AA on the blue
   fill. The lighter weight is what sets it apart from the label. */
const Amount = styled.span`
  font-weight: 400;
  font-variant-numeric: tabular-nums;
`

/* Words a phone leaves out of the review button; its name keeps them. */
const Wide = styled.span`
  @media (max-width: 560px) {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
`

const Note = styled.span`
  color: var(--color-faint);
  font-size: 12px;
  line-height: 16px;
  text-align: right;

  @media (max-width: 960px) {
    text-align: left;
  }
`

/* Where the rules are, then the facts that are not a count. */
const Bar = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 22px;
  min-height: 32px;
  margin-top: 18px;

  @media (max-width: 1100px) {
    gap: 4px 16px;
  }

  @media (max-width: 560px) {
    gap: 0 18px;
    margin-top: 10px;
  }

  @media (max-width: 359px) {
    gap: 0 11px;
  }
`

const QuietButton = styled.button`
  ${quietLink}
`

/* When the policy last changed: beside its link, or on a phone, where that
   would push "How it works" to a line of its own, with the facts. */
const Updated = styled.span`
  @media (max-width: 560px) {
    display: none;
  }
`

const ParamsToggle = styled.button`
  ${quietLink}
  ${quietToggle}
`

const Facts = styled.dl`
  display: flex;
  flex-wrap: wrap;
  gap: 4px 22px;
  margin: 0 0 0 auto;
  font-size: var(--fs-small);
  line-height: var(--lh-small);

  > div {
    display: flex;
    gap: 7px;
  }

  dt {
    color: var(--color-muted);
  }

  dd {
    margin: 0;
    color: var(--color-text);
    font-weight: 500;
    font-variant-numeric: tabular-nums;
  }

  @media (max-width: 1000px) {
    flex-basis: 100%;
    margin-left: 0;
  }

  @media (max-width: 560px) {
    font-size: 13px;
    line-height: 18px;
  }
`

/* "Policy updated 5 months ago": the date's own dot joins it to a link. */
const PhoneFact = styled.div`
  @media (min-width: 561px) {
    && {
      display: none;
    }
  }

  dd > span {
    color: inherit;
    font-weight: inherit;

    &::before {
      content: none;
    }
  }
`

const Drawer = styled.div<{ $open: boolean }>`
  display: grid;
  grid-template-rows: ${({ $open }) => ($open ? '1fr' : '0fr')};
  visibility: ${({ $open }) => ($open ? 'visible' : 'hidden')};
  transition:
    grid-template-rows 420ms cubic-bezier(0.16, 1, 0.3, 1),
    visibility 0s linear ${({ $open }) => ($open ? '0s' : '420ms')};

  > div {
    min-height: 0;
    overflow: hidden;
  }

  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
`

const ParamsPanel = styled(Surface)`
  margin-top: 12px;
`

const ParamsGrid = styled.dl`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  gap: 0 32px;
  margin: 0;
  padding: 6px 24px 14px;

  > div {
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
    padding: 14px 0 12px;
  }

  dd {
    margin: 0;
    color: var(--color-text);
    font-size: var(--fs-body);
    line-height: var(--lh-body);
    font-weight: 500;
    font-variant-numeric: tabular-nums;
    overflow-wrap: anywhere;
  }

  dd + dd {
    color: var(--color-faint);
    font-size: 12px;
    line-height: 16px;
    font-weight: 400;
  }

  @media (max-width: 860px) {
    padding: 4px 16px 10px;
  }

  /* On a phone a parameter is a line: its name, its value at the right, what
     it means under both. */
  @media (max-width: 560px) {
    grid-template-columns: minmax(0, 1fr);
    padding: 2px 16px;

    > div {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      align-items: baseline;
      gap: 4px 16px;
      padding: 11px 0;
    }

    > div + div {
      border-top: 1px solid var(--glass-border);
    }

    dt > * {
      color: var(--color-muted);
      font-size: var(--fs-small);
      line-height: var(--lh-small);
      font-weight: 400;
      letter-spacing: 0;
      text-transform: none;
    }

    dd {
      font-size: var(--fs-small);
      line-height: var(--lh-small);
      text-align: right;
    }

    dd + dd {
      grid-column: 1 / -1;
      text-align: left;
    }
  }
`

export interface RegistryParameter {
  label: string
  value?: React.ReactNode
  hint?: string
}

/** A figure worth a glance that is not a count of entries. */
export interface RegistryFact {
  label: string
  value: React.ReactNode
  /** What it was counted from, on hover. */
  title?: string
}

/**
 * A Kleros court's name as a phrase, for the explainer and the Parameters
 * hints of both list kinds: "xDai Curation" reads "xDai Curation court", a
 * name that already says it ("General Court") is left as it is, and a
 * trailing qualifier stays after the word: "xDai Curation court (Hidden
 * Voting)".
 */
export const courtPhrase = (name: string): string => {
  const match = name.match(/^(.*?)\s*(\([^)]*\))$/)
  const base = match ? match[1] : name
  const qualifier = match ? ` ${match[2]}` : ''
  return `${/court$/i.test(base) ? base : `${base} court`}${qualifier}`
}

/** What happens to the primary button's amount, per kind. */
const depositNoteFor = (kind: 'standard' | 'permanent', itemName: string) =>
  kind === 'permanent'
    ? `Locked, not spent: it stays locked while your ${itemName} is listed and comes back when you withdraw, unless a challenge succeeds.`
    : `A deposit, not a fee: it comes back when your ${itemName} follows the list’s policy.`

export const RegistryHeader = ({
  title,
  description,
  logoURI,
  chainId,
  address,
  verified,
  listOfLists = false,
  kind,
  itemName,
  primaryLabel,
  primaryAmount,
  depositNote,
  onPrimary,
  primaryPending = false,
  review,
  policyURI,
  onOpenPolicy,
  policyUpdated = true,
  facts,
  parameters,
  explainerId,
  explainerHeading,
  explainerSteps,
  loading,
  governance,
}: {
  title?: string
  description?: React.ReactNode
  logoURI?: string | null
  chainId?: number
  address: string
  /**
   * Kleros Verified: the chain's Kleros list of lists or registered on it
   * (useRegistryVerified); false is a Community list. Undefined while that
   * is loading or could not be read: no trust mark then, so the header
   * never calls a list Community without data.
   */
  verified?: boolean
  /** The registry is the chain's Kleros list of lists. */
  listOfLists?: boolean
  /** A Stake list carries the Stake tag; a standard list carries none. */
  kind: 'standard' | 'permanent'
  itemName: string
  primaryLabel: string
  /** The exact amount the button sends; also listed in Parameters. */
  primaryAmount?: React.ReactNode
  /** The line under the button: what happens to the amount. Defaults by kind. */
  depositNote?: React.ReactNode
  /** None: the list takes no new entries here (a badges list). */
  onPrimary?: () => void
  /**
   * Whether the list takes entries is still being read (a badges list does
   * not): the button and its note hold their place, with nothing to press,
   * so a button never shows and then goes.
   */
  primaryPending?: boolean
  /** The list's requests nobody has challenged, on the review page. */
  review?: { href: string; count: number }
  policyURI?: string | null
  onOpenPolicy?: () => void
  /**
   * Show when the policy last changed. Off where the history cannot be read
   * (Stake lists), so no placeholder appears and then vanishes.
   */
  policyUpdated?: boolean
  /** Two or three figures in a line; those not known yet are left out. */
  facts: RegistryFact[]
  parameters: RegistryParameter[]
  explainerId: string
  explainerHeading: string
  explainerSteps: ExplainerStep[]
  loading?: boolean
  /**
   * A control only the list's governor sees, under the action and its note
   * (components/curate/list-governance.tsx); it renders nothing for anyone
   * else, so the column keeps its height for everyone who is not.
   */
  governance?: React.ReactNode
}) => {
  const [paramsOpen, setParamsOpen] = useState(false)
  const policyStored = !!storedFileUrl(policyURI)
  const explorer = chainId
    ? getAddressPage({ networkId: chainId, address })
    : null

  return (
    <section aria-busy={loading} aria-label={title ?? 'List'}>
      <Top>
        <LogoPlace>
          <LogoMark key={logoURI ?? 'none'} value={logoURI} />
        </LogoPlace>
        <Names>
          <Title>
            {title ??
              (loading ? (
                <>
                  <VisuallyHidden>Loading the list</VisuallyHidden>
                  <SkeletonBlock
                    as="span"
                    $width="min(260px, 80%)"
                    $height="1em"
                    style={{ display: 'block' }}
                    aria-hidden
                  />
                </>
              ) : (
                'List'
              ))}
          </Title>
          <Marks>
            {chainId && <ChainLabel chainId={chainId} />}
            <KindTag kind={kind} />
            {verified !== undefined && (
              <TrustSlot>
                <TrustTag verified={verified} listOfLists={listOfLists} />
              </TrustSlot>
            )}
            <ContractLine>
              {explorer ? (
                <AddressWrap>
                  <ContractLink
                    href={explorer}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={`${address} · open in explorer`}
                  >
                    <VisuallyHidden>List contract </VisuallyHidden>
                    {truncateMiddle(address, 8, 6)}
                    <CurateIcon name="external" size={12} />
                    <VisuallyHidden>
                      {' '}
                      on the explorer (opens in a new tab)
                    </VisuallyHidden>
                  </ContractLink>
                  <CopyValue
                    value={address}
                    label="Copy list address"
                    reserve
                  />
                </AddressWrap>
              ) : (
                <Address title={address}>
                  {truncateMiddle(address, 8, 6)}
                </Address>
              )}
            </ContractLine>
          </Marks>
        </Names>
        {description ? (
          <Description>
            {description}
            <ListUse chainId={chainId} address={address} />
          </Description>
        ) : (
          loading && (
            <Description aria-hidden>
              <SkeletonBlock $width="min(420px, 90%)" $height="14px" />
            </Description>
          )
        )}

        <Action>
          {primaryPending ? (
            <>
              <SkeletonBlock
                $width="min(230px, 100%)"
                $height="44px"
                style={{ borderRadius: 'var(--radius-pill)' }}
                aria-hidden
              />
              <SkeletonBlock
                $width="min(400px, 100%)"
                $height="12px"
                aria-hidden
              />
            </>
          ) : (
            <>
              {(onPrimary || review) && (
                <Buttons>
                  {review && review.count > 0 && (
                    <ButtonLink to={review.href} $variant="secondary">
                      <span>
                        Review {integer.format(review.count)}
                        <Wide>
                          {' '}
                          open {review.count === 1 ? 'request' : 'requests'}
                        </Wide>
                      </span>
                    </ButtonLink>
                  )}
                  {onPrimary && (
                    <Button
                      type="button"
                      $variant="primary"
                      onClick={onPrimary}
                    >
                      <span>
                        {primaryLabel}
                        {primaryAmount && <Amount> · {primaryAmount}</Amount>}
                      </span>
                    </Button>
                  )}
                </Buttons>
              )}
              <Note>{depositNote ?? depositNoteFor(kind, itemName)}</Note>
            </>
          )}
          {governance}
        </Action>
      </Top>

      <Bar>
        {policyURI && onOpenPolicy && !policyStored && (
          <UnverifiedLink value={policyURI}>Listing policy</UnverifiedLink>
        )}
        {policyURI && onOpenPolicy && policyStored && (
          <QuietButton type="button" onClick={onOpenPolicy}>
            <CurateIcon name="policy" size={15} />
            <span>
              Listing policy
              {policyUpdated && (
                <Updated>
                  <PolicyUpdatedBadge registryAddress={address} kind={kind} />
                </Updated>
              )}
            </span>
          </QuietButton>
        )}
        <ParamsToggle
          type="button"
          aria-expanded={paramsOpen}
          aria-controls="registry-parameters"
          onClick={() => setParamsOpen((open) => !open)}
        >
          <CurateIcon name="layers" size={15} />
          <span>Parameters</span>
          <CurateIcon name="chevron-down" size={14} />
        </ParamsToggle>
        <Explainer
          embedded
          quiet
          id={explainerId}
          eyebrow="How it works"
          heading={explainerHeading}
          steps={explainerSteps}
          footer={
            policyURI && onOpenPolicy && !policyStored ? (
              <UnverifiedLink value={policyURI}>
                Read the listing policy
              </UnverifiedLink>
            ) : policyURI && onOpenPolicy ? (
              <ButtonAnchor
                as="button"
                type="button"
                $variant="secondary"
                $size="sm"
                onClick={onOpenPolicy}
              >
                Read the listing policy
              </ButtonAnchor>
            ) : undefined
          }
        />
        {facts.length > 0 && (
          <Facts>
            {policyURI && onOpenPolicy && policyStored && (
              <PhoneFact>
                <dt>Policy</dt>
                <dd>
                  <PolicyUpdatedBadge registryAddress={address} kind={kind} />
                </dd>
              </PhoneFact>
            )}
            {facts.map((fact) => (
              <div key={fact.label} title={fact.title}>
                <dt>{fact.label}</dt>
                <dd>{fact.value}</dd>
              </div>
            ))}
          </Facts>
        )}
      </Bar>

      <Drawer $open={paramsOpen} id="registry-parameters">
        <div>
          <ParamsPanel $padding="none">
            <ParamsGrid aria-label="Parameters">
              {parameters.map((parameter) => (
                <div key={parameter.label}>
                  <dt>
                    <Label $tone="faint">{parameter.label}</Label>
                  </dt>
                  <dd>{parameter.value ?? '—'}</dd>
                  {parameter.hint && <dd>{parameter.hint}</dd>}
                </div>
              ))}
            </ParamsGrid>
          </ParamsPanel>
        </div>
      </Drawer>
    </section>
  )
}

export default RegistryHeader
