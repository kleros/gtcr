/**
 * Before adding a new explorer, make sure it respects the format:
 * `/block/${block}`
 * `/address/${address}`
 * `/tx/`${txHash}`
 */

import { gnosis } from 'config/chains'

export type Reference = {
  id: string
  deprecated?: boolean
  namespaceId: string
  name: string
  /** Other names people look it up by: its ticker, its old name. */
  aka?: string
  explorer: string // must respect BIP-0122
}

export type Namespace = {
  id: string
  test: (s: string) => boolean
}

// Hacky definition of rich-addresses. Refactor into two jsons in the future?
// Hasn't been done because regex doesn't go well with json.

export const namespaces: Namespace[] = [
  {
    id: 'eip155',
    test: (s) => /^0x[a-fA-F0-9]{40}$/.test(s),
  },
  {
    id: 'bip122',
    test: (s) =>
      /(^[13]{1}[a-km-zA-HJ-NP-Z1-9]{26,33}$)|(^bc1[a-z0-9]{39,59}$)/.test(s),
  },
  {
    id: 'solana',
    test: (s: string) => /(^[1-9A-HJ-NP-Za-km-z]{32,44}$)/.test(s),
  },
  {
    id: 'tvm',
    test: (s: string) =>
      /^(0|-1):[a-fA-F0-9]{64}$/.test(s) ||
      /^[EU][Qf][A-Za-z0-9_-]{46}$/.test(s),
  },
  {
    id: 'stacks',
    // c32check: the version and a 24-byte payload, 39 to 41 characters in
    // all (most are 41).
    test: (s: string) => /^(SP|ST)[\da-km-zA-HJ-NP-Z]{37,39}$/.test(s),
  },
]

/** A network's CAIP-2 id: "eip155:8453". */
export const networkIdOf = (reference: Reference): string =>
  `${reference.namespaceId}:${reference.id}`

/**
 * A network's name as people say it, for a row with little room: "Ethereum",
 * "Avalanche". A test network keeps its whole name ("Ethereum Sepolia").
 */
export const shortNetworkName = (name: string): string =>
  name.replace(/\s+(Mainnet|C-Chain)$/i, '')

// https://github.com/ethereum-lists/chains
export const references: Reference[] = [
  {
    id: '1',
    namespaceId: 'eip155',
    name: 'Ethereum Mainnet',
    explorer: 'etherscan.io',
  },
  {
    id: '11155111',
    namespaceId: 'eip155',
    name: 'Ethereum Sepolia',
    explorer: 'sepolia.etherscan.io',
  },
  {
    id: '56',
    namespaceId: 'eip155',
    name: 'BNB Smart Chain',
    aka: 'BSC Binance',
    explorer: 'bscscan.com',
  },
  {
    id: '100',
    namespaceId: 'eip155',
    name: 'Gnosis',
    aka: 'xDAI GNO',
    explorer: new URL(gnosis.blockExplorers.default.url).host,
  },
  {
    id: '137',
    namespaceId: 'eip155',
    name: 'Polygon',
    aka: 'POL MATIC',
    explorer: 'polygonscan.com',
  },
  {
    id: '000000000019d6689c085ae165831e93',
    namespaceId: 'bip122',
    name: 'Bitcoin',
    aka: 'BTC',
    explorer: 'mempool.space',
  },
  {
    deprecated: true,
    id: '4sGjMW1sUnHzSxGspuhpqLDx6wiyjNtZ',
    namespaceId: 'solana',
    name: 'Solana',
    explorer: 'solscan.io',
  },
  {
    id: '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp',
    namespaceId: 'solana',
    name: 'Solana',
    explorer: 'solscan.io',
  },
  {
    id: '8453',
    namespaceId: 'eip155',
    name: 'Base Mainnet',
    explorer: 'basescan.org',
  },
  {
    id: '42161',
    namespaceId: 'eip155',
    name: 'Arbitrum One',
    explorer: 'arbiscan.io',
  },
  {
    id: '1284',
    namespaceId: 'eip155',
    name: 'Moonbeam',
    aka: 'GLMR',
    explorer: 'moonscan.io',
  },
  {
    id: '59144',
    namespaceId: 'eip155',
    name: 'Linea',
    explorer: 'lineascan.build',
  },
  {
    id: '10',
    namespaceId: 'eip155',
    name: 'Optimism',
    aka: 'OP Mainnet',
    explorer: 'optimistic.etherscan.io',
  },
  {
    id: '4326',
    namespaceId: 'eip155',
    name: 'MegaETH',
    explorer: 'megaeth.blockscout.com',
  },
  {
    id: '369',
    namespaceId: 'eip155',
    name: 'PulseChain',
    aka: 'PLS',
    explorer: 'otter.pulsechain.com',
  },
  {
    id: '250',
    namespaceId: 'eip155',
    name: 'Fantom Opera',
    aka: 'FTM',
    explorer: 'explorer.fantom.network',
  },
  {
    id: '1285',
    namespaceId: 'eip155',
    name: 'Moonriver',
    aka: 'MOVR',
    explorer: 'moonriver.moonscan.io',
  },
  {
    id: '43114',
    namespaceId: 'eip155',
    name: 'Avalanche C-Chain',
    aka: 'AVAX',
    explorer: 'snowtrace.io',
  },
  {
    id: '25',
    namespaceId: 'eip155',
    name: 'Cronos Mainnet',
    explorer: 'cronoscan.com',
  },
  {
    id: '199',
    namespaceId: 'eip155',
    name: 'BitTorrent Chain Mainnet',
    aka: 'BTT',
    explorer: 'bttcscan.com',
  },
  {
    id: '1101',
    namespaceId: 'eip155',
    name: 'Polygon zkEVM',
    explorer: 'zkevm.polygonscan.com',
  },
  {
    id: '1111',
    namespaceId: 'eip155',
    name: 'WEMIX3.0 Mainnet',
    explorer: 'wemixscan.com',
  },
  {
    id: '534352',
    namespaceId: 'eip155',
    name: 'Scroll',
    explorer: 'scrollscan.dev',
  },
  {
    id: '42220',
    namespaceId: 'eip155',
    name: 'Celo',
    explorer: 'celoscan.io',
  },
  {
    id: '324',
    namespaceId: 'eip155',
    name: 'zkSync Mainnet',
    explorer: 'zksync.blockscout.com',
  },
  {
    id: '146',
    namespaceId: 'eip155',
    name: 'Sonic',
    explorer: 'sonicscan.org',
  },
  {
    id: '81457',
    namespaceId: 'eip155',
    name: 'Blast',
    explorer: 'blastscan.io',
  },
  {
    id: '9745',
    namespaceId: 'eip155',
    name: 'Plasma',
    aka: 'XPL',
    explorer: 'explorer.plasma.to',
  },
  {
    id: '999',
    namespaceId: 'eip155',
    name: 'Hyperliquid',
    aka: 'HYPE HyperEVM',
    explorer: 'hyperevmscan.io',
  },
  {
    id: '747474',
    namespaceId: 'eip155',
    name: 'Katana',
    explorer: 'katanascan.com',
  },
  {
    id: '130',
    namespaceId: 'eip155',
    name: 'Unichain',
    explorer: 'unichain.blockscout.com',
  },
  {
    id: '80094',
    namespaceId: 'eip155',
    name: 'Berachain',
    explorer: 'berascan.com',
  },
  {
    id: '480',
    namespaceId: 'eip155',
    name: 'World Chain',
    aka: 'WLD Worldcoin',
    explorer: 'worldscan.org',
  },
  {
    id: '4663',
    namespaceId: 'eip155',
    name: 'Robinhood Chain',
    explorer: 'robinhoodchain.blockscout.com',
  },
  {
    id: '5042',
    namespaceId: 'eip155',
    name: 'Arc Mainnet',
    explorer: 'arc.etherscan.io',
  },
  {
    id: '-239',
    namespaceId: 'tvm',
    name: 'TON',
    aka: 'Toncoin',
    explorer: 'tonscan.org',
  },
  {
    id: '1',
    namespaceId: 'stacks',
    name: 'Stacks',
    aka: 'STX',
    explorer: 'explorer.hiro.so',
  },
]

// Generate a map for fast and clean access

const namespacesMap: { [namespaceId: string]: Namespace } = {}

const referencesMap: {
  [namespaceId: string]: { [referenceId: string]: Reference }
} = {}

references.forEach((reference) => {
  const namespaceId = reference.namespaceId
  if (namespacesMap[namespaceId] === undefined) {
    namespacesMap[namespaceId] = namespaces.find(
      (namespace) => namespace.id === reference.namespaceId,
    ) as Namespace
    referencesMap[namespaceId] = {}
  }
  referencesMap[namespaceId][reference.id] = reference
})

export type RichAddress = {
  crude: string
  address: string
  link: string
  reference: Reference
  passedTest: boolean
}

const hasOwn = (map: object, key: string) =>
  Object.prototype.hasOwnProperty.call(map, key)

export const parseRichAddress = (crude: string): RichAddress | null => {
  if (typeof crude !== 'string' || !crude) return null
  // "<namespace>:<reference>:<address>". The address is everything after
  // the second colon: a raw TON address ("0:<64 hex>", which the tvm test
  // accepts) holds a colon of its own.
  const [namespaceId, referenceId, ...rest] = crude.split(':')
  if (rest.length === 0) return null
  const address = rest.join(':')
  // Own keys only. Values are written by anyone: "__proto__:constructor:x"
  // or "eip155:toString:x" would otherwise read Object's own members as a
  // network and crash every page that shows the entry.
  // namespace not found
  if (!hasOwn(namespacesMap, namespaceId)) return null
  // reference not found
  if (!hasOwn(referencesMap[namespaceId], referenceId)) return null

  const reference = referencesMap[namespaceId][referenceId]
  // correct rich address
  const link = `https://${reference.explorer}/address/${address}`
  const passedTest = namespacesMap[namespaceId].test(address)
  return { reference, crude, address, link, passedTest }
}

/**
 * The address in a block explorer's link, on the explorer's own network:
 * "https://basescan.org/token/0x…" reads "eip155:8453:0x…". Nothing for a
 * link to another site, or to a page that is not an address's.
 */
export const richAddressFromLink = (text: string): string | undefined => {
  let url: URL
  try {
    url = new URL(text.trim())
  } catch {
    return undefined
  }
  const host = url.host.replace(/^www\./, '')
  const reference = references.find(
    ({ deprecated, explorer }) => !deprecated && explorer === host,
  )
  if (!reference) return undefined
  const { test } = namespacesMap[reference.namespaceId]
  const address = url.pathname.split('/').find((part) => test(part))
  return address
    ? `${reference.namespaceId}:${reference.id}:${address}`
    : undefined
}

/** The network of a CAIP-2 id, if this app knows it. */
export const referenceOf = (network: string): Reference | undefined => {
  const [namespaceId, id] = network.split(':')
  return hasOwn(referencesMap, namespaceId) &&
    hasOwn(referencesMap[namespaceId], id)
    ? referencesMap[namespaceId][id]
    : undefined
}

const CHAIN_ID_LABEL = /\bchain[\s_-]*id\b/i

/**
 * The network a "chain id" column's number stands for, if this app knows it:
 * 43114 says Avalanche to few people.
 */
export const chainOfId = (
  label: unknown,
  value: unknown,
): Reference | undefined => {
  if (typeof label !== 'string' || !CHAIN_ID_LABEL.test(label)) return undefined
  if (typeof value !== 'string' && typeof value !== 'number') return undefined
  const id = String(value).trim()
  return /^\d+$/.test(id) && hasOwn(referencesMap.eip155, id)
    ? referencesMap.eip155[id]
    : undefined
}
