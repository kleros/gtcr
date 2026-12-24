import { fallback, http, type Transport } from 'wagmi'
import { mainnet, gnosis, sepolia, SUPPORTED_CHAINS } from './chains'

// Optional: without a key every chain falls back to the public RPCs below,
// so a missing key degrades to slower reads instead of a blank app.
const alchemyApiKey: string | undefined =
  import.meta.env.REACT_APP_ALCHEMY_API_KEY ||
  process.env.REACT_APP_ALCHEMY_API_KEY ||
  undefined

if (!alchemyApiKey && import.meta.env.DEV)
  console.warn(
    'REACT_APP_ALCHEMY_API_KEY is not set: using public RPC endpoints only.',
  )

const alchemyChainSlugs: Record<number, string> = {
  [mainnet.id]: 'eth-mainnet',
  [sepolia.id]: 'eth-sepolia',
  [gnosis.id]: 'gnosis-mainnet',
}

export const getAlchemyRpcUrl = (chainId: number): string | undefined => {
  const slug = alchemyChainSlugs[chainId]
  if (!slug || !alchemyApiKey) return undefined
  return `https://${slug}.g.alchemy.com/v2/${alchemyApiKey}`
}

/**
 * Ordered RPC endpoints per chain: the first URL is the primary, the rest
 * are fallbacks. Both the wagmi transports below and the ethers provider
 * built in hooks/ethers-adapters.ts walk this list in order, so a single
 * endpoint outage no longer takes down all chain reads (which previously
 * blanked every item card, since their status computation waits on
 * `fetchArbitrable` and a block-timestamp fetch).
 *
 * Gnosis is public-first: its public RPC doesn't enforce Alchemy's
 * 10k-result cap on `getLogs` (see utils/fetch-policy-history.ts) and
 * handles the app's read volume fine — scout already runs entirely on it.
 * Mainnet and Sepolia stay Alchemy-first because public mainnet endpoints
 * reject the wide-range `getLogs` scans of the policy history.
 */
// Only Alchemy is batched: its batch support is known-good, while public
// endpoints vary — a batching quirk on a primary endpoint would defeat the
// fallback ordering. `batch` is tagged where each URL is built so no code
// needs to re-derive an endpoint's provenance from its URL string.
interface RpcEndpoint {
  url: string
  batch: boolean
}

/**
 * One more public node per chain, asked last. The chains' default public
 * endpoint can refuse a whole network for a while (Ethereum's answered every
 * anonymous read with 429 when this was added), and with the Alchemy key
 * missing or refused it was the only one left.
 */
const LAST_RESORT: Record<number, string> = {
  [mainnet.id]: 'https://ethereum-rpc.publicnode.com',
  [gnosis.id]: 'https://gnosis-rpc.publicnode.com',
  [sepolia.id]: 'https://ethereum-sepolia-rpc.publicnode.com',
}

const getOrderedRpcEndpoints = (chainId: number): RpcEndpoint[] => {
  const publicUrl = SUPPORTED_CHAINS.find((c) => Number(c.id) === chainId)
    ?.rpcUrls.default.http[0]
  const alchemyUrl = getAlchemyRpcUrl(chainId)
  const publicEndpoint = publicUrl ? [{ url: publicUrl, batch: false }] : []
  const alchemyEndpoint = alchemyUrl ? [{ url: alchemyUrl, batch: true }] : []
  const lastResort = LAST_RESORT[chainId]
    ? [{ url: LAST_RESORT[chainId], batch: false }]
    : []
  return chainId === gnosis.id
    ? [...publicEndpoint, ...alchemyEndpoint, ...lastResort]
    : [...alchemyEndpoint, ...publicEndpoint, ...lastResort]
}

/** The same endpoints as the transports, in the same order, as bare URLs. */
export const getRpcUrls = (chainId: number): string[] =>
  getOrderedRpcEndpoints(chainId).map(({ url }) => url)

export const transports: Record<number, Transport> = Object.fromEntries(
  SUPPORTED_CHAINS.map((chain) => [
    chain.id,
    fallback(
      getOrderedRpcEndpoints(Number(chain.id)).map(({ url, batch }) =>
        http(url, batch ? { batch: true } : undefined),
      ),
    ),
  ]),
)
