import React from 'react'
import styled from 'styled-components'
import ReactBlockies from 'react-blockies'
import { getAddress } from 'viem'
import { NETWORKS, NETWORKS_INFO } from 'config/networks'
import { getAddressPage } from 'utils/network-utils'
import { formatDate } from 'utils/time'
import ChainLogo from 'components/chain-logo'
import Tooltip from 'components/ui/Tooltip'
import { CurateIcon } from 'components/curate/icons'
import { CopyValue } from 'components/curate/chrome-address'
import {
  Tag,
  SegmentedControl,
  SkeletonBlock,
} from 'components/curate/primitives'
import { TESTNET_CHAIN_IDS } from 'pages/dashboard/view'
import { chainName } from './data'
import { When } from './parts'
import type { ChainActivity, Scope } from './view'

/*
 * Who the address is: its picture, the address itself, whole at every width,
 * with its copy and explorer controls, and one line that says what it is on
 * Curate and since when. Where it is active on several chains, the switch
 * beside it picks which of them the page describes.
 */

const Head = styled.header`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 18px 32px;
  margin-bottom: 22px;
`

const Who = styled.div`
  display: grid;
  grid-template-columns: 56px minmax(0, 1fr) auto;
  grid-template-areas:
    'picture address tools'
    'picture about about';
  align-items: center;
  gap: 2px 16px;
  min-width: 0;

  /* Nothing to say about it: the address alone beside its picture. */
  @media (min-width: 721px) {
    &[data-bare] {
      grid-template-areas: 'picture address tools';
    }
  }

  @media (max-width: 720px) {
    grid-template-columns: 44px minmax(0, 1fr) auto;
    grid-template-areas:
      'picture about tools'
      'address address address';
    gap: 12px;
    width: 100%;
  }
`

const Picture = styled.span`
  grid-area: picture;
  width: 56px;
  height: 56px;
  overflow: hidden;
  border-radius: var(--radius-pill);
  background: var(--color-raised);

  canvas {
    display: block;
    width: 100% !important;
    height: 100% !important;
  }

  @media (max-width: 720px) {
    width: 44px;
    height: 44px;
  }
`

/* Its 42 characters fill a phone's line exactly, and stop growing where they
   would read as a headline. */
const Address = styled.h1`
  grid-area: address;
  min-width: 0;
  margin: 0;
  color: var(--color-text);
  font-family: var(--font-mono);
  font-size: clamp(13px, 1.2vw + 5px, 22px);
  line-height: 1.35;
  font-weight: 500;
  letter-spacing: -0.01em;
  overflow-wrap: anywhere;

  @media (max-width: 720px) {
    font-size: clamp(
      11px,
      calc((100vw - 2 * var(--horizontal-padding)) / 25),
      20px
    );
    letter-spacing: -0.02em;
  }
`

const About = styled.div`
  grid-area: about;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px 8px;
  min-height: 22px;
  margin: 0;
  color: var(--color-muted);
  font-size: var(--fs-small);
  line-height: 20px;

  b {
    color: var(--color-text);
    font-weight: 500;
  }

  /* "since 25 Jul 2025" moves to the next line whole. */
  time,
  [data-since] {
    white-space: nowrap;
  }

  > span + span::before {
    content: '·';
    margin-right: 8px;
    color: var(--color-faint);
  }

  /* Beside the picture on a phone, a line each: no dot is left to start one. */
  @media (max-width: 720px) {
    flex-direction: column;
    align-items: flex-start;

    > span + span::before {
      content: none;
    }
  }
`

const Tools = styled.span`
  grid-area: tools;
  display: inline-flex;
  align-items: center;
  gap: 6px;
`

/* One link per chain the address acted on, to that chain's explorer. */
const ExplorerLink = styled.a`
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 28px;
  padding: 0 4px;
  border-radius: var(--radius-sm);
  color: var(--color-muted);
  font-size: var(--fs-small);
  line-height: 20px;
  font-weight: 500;
  white-space: nowrap;
  text-decoration: none;
  transition: color var(--motion);

  > svg:last-child {
    color: var(--color-faint);
  }

  &:hover {
    color: var(--color-text);
  }

  &:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 2px;
  }

  /* Beside the picture on a phone there is room for the logo alone. */
  @media (max-width: 720px) {
    padding: 0 2px;

    > [data-name] {
      display: none;
    }
  }
`

const LinkSkeleton = styled(SkeletonBlock)`
  width: 92px;
  min-height: 14px;
`

const roleList = new Intl.ListFormat('en-GB', { type: 'conjunction' })

/** "Curator and juror". */
const roleWords = (roles: string[]) => {
  const said = roleList.format(roles.map((role) => role.toLowerCase()))
  return said.charAt(0).toUpperCase() + said.slice(1)
}

export const ProfileHead = ({
  address,
  isYou,
  isZero,
  loading,
  roles,
  rolesKnown = true,
  listed = false,
  first,
  last,
  firstKnown = true,
  chains,
  scope,
  onScope,
  now,
}: {
  address: string
  isYou: boolean
  isZero: boolean
  loading: boolean
  /** What the address is on Curate; undefined until every read has settled. */
  roles?: string[]
  /** False when a read failed: no role found says nothing then. */
  rolesKnown?: boolean
  /** An entry on some list names it. */
  listed?: boolean
  /** Its first and last action in the scope, unix seconds. */
  first?: number
  last?: number
  /** False when the read stopped before the oldest actions. */
  firstKnown?: boolean
  /** Chains the address acted on or governs a list on, busiest first. */
  chains: ChainActivity[]
  scope: Scope
  onScope: (value: string) => void
  now: number
}) => {
  // Until the chains are known one round skeleton stands in for the marks. An
  // address with no actions gets the main networks' explorers.
  const explorers = (
    chains.length > 0
      ? chains.map((chain) => chain.chainId)
      : [NETWORKS.ethereum, NETWORKS.gnosis]
  ).map((chainId) => ({
    chainId,
    name:
      NETWORKS_INFO[chainId as keyof typeof NETWORKS_INFO]?.explorers?.[0]
        ?.name ?? 'the block explorer',
    href: getAddressPage({ networkId: chainId, address }),
  }))
  const mainnets = chains.filter(
    (chain) => !TESTNET_CHAIN_IDS.includes(chain.chainId),
  )
  const scopes = [
    // One main network is all of them: it stands for itself.
    ...(mainnets.length === 1 ? [] : [{ value: 'all', label: 'All chains' }]),
    ...chains.map((chain) => ({
      value: String(chain.chainId),
      label: chainName(chain.chainId),
      // Left out of "All chains": what is tried there is practice.
      tag: TESTNET_CHAIN_IDS.includes(chain.chainId) ? 'testnet' : undefined,
    })),
  ]
  const only = mainnets.length === 1 ? String(mainnets[0].chainId) : 'all'
  const current = scope === 'all' ? only : String(scope)
  // A link to a chain the address never used keeps its way back.
  if (!scopes.some((option) => option.value === current))
    scopes.push({
      value: current,
      label: chainName(Number(current)),
      tag: undefined,
    })
  const known = roles !== undefined
  const unread = known && roles.length === 0 && !rolesKnown && !isZero
  const bare = unread && !isYou
  // Checksummed, as a wallet writes it: a copy of it can be verified.
  const written = getAddress(address)

  return (
    <Head>
      <Who data-bare={bare ? '' : undefined}>
        <Picture aria-hidden>
          <ReactBlockies seed={address} size={8} scale={8} />
        </Picture>
        <Address>{written}</Address>
        <Tools>
          <CopyValue value={written} variant="round" />
          {loading ? (
            <LinkSkeleton aria-hidden />
          ) : (
            explorers.map((explorer) => (
              <Tooltip
                key={explorer.chainId}
                title={`View on ${explorer.name} (${chainName(explorer.chainId)})`}
              >
                <ExplorerLink
                  href={explorer.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`View on ${explorer.name}, ${chainName(explorer.chainId)} (opens in a new tab)`}
                >
                  <ChainLogo chainId={explorer.chainId} size={18} />
                  <span data-name="">{explorer.name}</span>
                  <CurateIcon name="external" size={12} />
                </ExplorerLink>
              </Tooltip>
            ))
          )}
        </Tools>
        {/* Nothing is said of an address nobody could look up. */}
        {!bare && (
          <About>
            {isYou && (
              <Tag title="The connected wallet">
                <CurateIcon name="user" size={12} />
                This is you
              </Tag>
            )}
            {!known ? (
              <SkeletonBlock $width="220px" $height="12px" aria-hidden />
            ) : unread ? null : isZero ? (
              <span>The zero address: nobody holds its key</span>
            ) : (
              <>
                <span>
                  <b>
                    {roles.length > 0
                      ? roleWords(roles)
                      : listed
                        ? 'Listed on Curate'
                        : 'Not on Curate yet'}
                  </b>
                  {first !== undefined && firstKnown && (
                    <>
                      {' '}
                      <span data-since>since {formatDate(first)}</span>
                    </>
                  )}
                </span>
                {last !== undefined && (
                  <span>
                    Last action <When timestamp={last} now={now} />
                  </span>
                )}
              </>
            )}
          </About>
        )}
      </Who>
      {scopes.length > 1 && (
        <SegmentedControl
          ariaLabel="Chain"
          value={current}
          onChange={(value) => onScope(value === only ? 'all' : value)}
          options={scopes}
        />
      )}
    </Head>
  )
}

export default ProfileHead
