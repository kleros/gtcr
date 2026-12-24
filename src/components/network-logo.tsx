import React from 'react'
import styled from 'styled-components'
import { referenceOf } from 'utils/rich-address'

/*
 * A network's own logo, round, 16px beside text. Networks are round and
 * lists and entries are square, so a row with both says which is which.
 *
 * It stands beside the network's name, or beside an address whose title says
 * it; the picture itself is hidden from assistive technology.
 */

/** Each logo's file name in assets/images/networks, by CAIP-2 network id. */
const FILES: Record<string, string> = {
  'eip155:1': 'ethereum',
  'eip155:10': 'optimism',
  'eip155:25': 'cronos',
  'eip155:56': 'binance-smart-chain',
  'eip155:100': 'gnosis',
  'eip155:130': 'unichain',
  'eip155:137': 'polygon',
  'eip155:146': 'sonic',
  'eip155:199': 'bittorrent',
  'eip155:250': 'fantom',
  'eip155:324': 'zksync',
  'eip155:369': 'pulsechain',
  'eip155:480': 'world',
  'eip155:999': 'hyper-evm',
  'eip155:1101': 'polygon',
  'eip155:1111': 'wemix',
  'eip155:1284': 'moonbeam',
  'eip155:1285': 'moonriver',
  'eip155:4326': 'mega-eth',
  'eip155:4663': 'robinhood',
  'eip155:5042': 'arc',
  'eip155:8453': 'base',
  'eip155:9745': 'plasma',
  'eip155:42161': 'arbitrum',
  'eip155:42220': 'celo',
  'eip155:43114': 'avalanche',
  'eip155:59144': 'linea',
  'eip155:80094': 'berachain',
  'eip155:81457': 'blast',
  'eip155:534352': 'scroll',
  'eip155:747474': 'katana',
  'eip155:11155111': 'ethereum',
  'bip122:000000000019d6689c085ae165831e93': 'bitcoin',
  'solana:4sGjMW1sUnHzSxGspuhpqLDx6wiyjNtZ': 'solana',
  'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp': 'solana',
  'stacks:1': 'stacks',
  'tvm:-239': 'ton',
}

/** Test networks wear their network's logo in grey. */
const TEST_NETWORKS = new Set(['eip155:11155111'])

// Files of their own, never inlined: a page shows a handful of them.
const urls = import.meta.glob<string>('../assets/images/networks/*.svg', {
  query: '?no-inline',
  import: 'default',
  eager: true,
})

export const networkLogoUrl = (network: string): string | undefined =>
  Object.prototype.hasOwnProperty.call(FILES, network)
    ? urls[`../assets/images/networks/${FILES[network]}.svg`]
    : undefined

const Mark = styled.span<{ $size: number }>`
  position: relative;
  display: inline-grid;
  flex: 0 0 auto;
  place-items: center;
  width: ${({ $size }) => $size}px;
  height: ${({ $size }) => $size}px;
  overflow: hidden;
  border-radius: var(--radius-pill);
  background: var(--color-raised);
  color: var(--color-muted);
  font-family: var(--font-sans);
  font-size: ${({ $size }) => Math.round($size * 0.58)}px;
  line-height: 1;
  font-weight: 600;

  > img {
    display: block;
    width: 100%;
    height: 100%;
  }

  &[data-test-network] > img {
    filter: grayscale(1);
  }

  /* An edge for the marks as dark, or as light, as the page. */
  &::after {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: inherit;
    box-shadow: inset 0 0 0 1px
      color-mix(in srgb, var(--color-text) 14%, transparent);
  }
`

const NetworkLogo = ({
  network,
  size = 16,
  className,
}: {
  /** CAIP-2: "eip155:8453". */
  network: string
  size?: number
  className?: string
}) => {
  const url = networkLogoUrl(network)
  return (
    <Mark
      $size={size}
      className={className}
      aria-hidden
      data-test-network={TEST_NETWORKS.has(network) || undefined}
    >
      {url ? (
        <img src={url} alt="" width={size} height={size} />
      ) : (
        referenceOf(network)?.name.charAt(0)
      )}
    </Mark>
  )
}

const Named = styled.span`
  white-space: nowrap;

  > ${Mark} {
    margin-right: 5px;
    vertical-align: -2.5px;
  }
`

/** A network in a line of text: its logo, then its name. */
export const NetworkName = ({
  network,
  name,
  size = 14,
}: {
  /** CAIP-2; without it the name stands alone. */
  network?: string
  name: string
  size?: number
}) => (
  <Named>
    {network && <NetworkLogo network={network} size={size} />}
    {name}
  </Named>
)

export default NetworkLogo
