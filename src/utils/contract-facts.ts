import { decodeAbiParameters, hexToString, type Hex } from 'viem'

/*
 * What an address says about itself on its own chain: whether it holds a
 * contract and, for a token, its name, symbol and decimals. The entry page
 * and Review show it beside what the submitter wrote, so a reader can see a
 * wrong symbol without leaving the page.
 *
 * One batched read per address, from the network's public endpoint (they
 * answer browsers and take batches; checked 24 Dec 2026). The app's own
 * nodes cover only the chains its lists live on, while entries point at
 * contracts on dozens. A network missing here is simply not checked.
 */
export const READ_ENDPOINTS: Record<number, string[]> = {
  1: ['https://ethereum-rpc.publicnode.com', 'https://eth.drpc.org'],
  10: ['https://mainnet.optimism.io', 'https://optimism-rpc.publicnode.com'],
  25: ['https://evm.cronos.org'],
  56: ['https://bsc-rpc.publicnode.com'],
  100: ['https://rpc.gnosischain.com', 'https://gnosis-rpc.publicnode.com'],
  130: ['https://mainnet.unichain.org'],
  137: ['https://polygon-bor-rpc.publicnode.com', 'https://polygon.drpc.org'],
  146: ['https://rpc.soniclabs.com'],
  199: ['https://rpc.bittorrentchain.io'],
  324: ['https://mainnet.era.zksync.io'],
  369: ['https://rpc.pulsechain.com'],
  480: ['https://worldchain-mainnet.g.alchemy.com/public'],
  999: ['https://rpc.hyperliquid.xyz/evm'],
  1101: ['https://zkevm-rpc.com'],
  1111: ['https://api.wemix.com'],
  1284: ['https://rpc.api.moonbeam.network'],
  1285: ['https://rpc.api.moonriver.moonbeam.network'],
  4326: ['https://mainnet.megaeth.com/rpc'],
  4663: ['https://rpc.mainnet.chain.robinhood.com'],
  5042: ['https://arc-rpc.publicnode.com'],
  8453: ['https://mainnet.base.org', 'https://base-rpc.publicnode.com'],
  9745: ['https://rpc.plasma.to'],
  42161: [
    'https://arb1.arbitrum.io/rpc',
    'https://arbitrum-one-rpc.publicnode.com',
  ],
  42220: ['https://forno.celo.org', 'https://celo-rpc.publicnode.com'],
  43114: [
    'https://api.avax.network/ext/bc/C/rpc',
    'https://avalanche-c-chain-rpc.publicnode.com',
  ],
  59144: ['https://rpc.linea.build', 'https://linea-rpc.publicnode.com'],
  80094: ['https://rpc.berachain.com'],
  534352: ['https://rpc.scroll.io'],
  747474: ['https://rpc.katana.network'],
  11155111: ['https://ethereum-sepolia-rpc.publicnode.com'],
}

const READ_TIMEOUT_MS = 8_000

export interface ContractFacts {
  /** False for a plain wallet, or an address nothing was deployed at. */
  isContract: boolean
  /** A token's own answers; absent when the contract does not give one. */
  name?: string
  symbol?: string
  decimals?: number
}

/** A wallet that delegates to a contract (EIP-7702) holds 0xef0100 + address. */
const isDelegation = (code: string) =>
  code.length === 48 && code.toLowerCase().startsWith('0xef0100')

/** `name()` and `symbol()`: an ABI string, or bytes32 on some early tokens. */
export const decodeText = (data: unknown): string | undefined => {
  if (typeof data !== 'string' || data.length < 66) return undefined
  const hex = data as Hex
  let text: string
  try {
    text =
      data.length === 66
        ? hexToString(hex, { size: 32 })
        : decodeAbiParameters([{ type: 'string' }], hex)[0]
  } catch {
    return undefined
  }
  // eslint-disable-next-line no-control-regex -- padding inside a bytes32
  return text.replace(/\u0000/g, '').trim() || undefined
}

export const decodeDecimals = (data: unknown): number | undefined => {
  if (typeof data !== 'string' || !/^0x[0-9a-f]{64}$/i.test(data))
    return undefined
  const value = BigInt(data)
  return value <= 255n ? Number(value) : undefined
}

interface RpcAnswer {
  id?: number
  result?: unknown
  error?: unknown
}

/**
 * Whether the contract itself refused the call, which is an answer: it has no
 * such function. Any other error (a rate limit, a node at fault) is none, and
 * must not read as a token without a name. Every endpoint above says "revert"
 * (asked 24 Dec 2026).
 */
const isRefusal = (error: unknown): boolean => {
  const { code, message } = (error ?? {}) as {
    code?: unknown
    message?: unknown
  }
  return (
    code === 3 ||
    /revert|opcode|out of gas|invalid jump|stack (under|over)flow/i.test(
      String(message ?? ''),
    )
  )
}

const CALLS = [
  { method: 'eth_getCode' },
  { method: 'eth_call', data: '0x06fdde03' },
  { method: 'eth_call', data: '0x95d89b41' },
  { method: 'eth_call', data: '0x313ce567' },
]

const readFrom = async (
  url: string,
  address: string,
): Promise<ContractFacts> => {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(
      CALLS.map(({ method, data }, id) => ({
        jsonrpc: '2.0',
        id,
        method,
        params: data ? [{ to: address, data }, 'latest'] : [address, 'latest'],
      })),
    ),
    signal: AbortSignal.timeout(READ_TIMEOUT_MS),
  })
  if (!response.ok) throw new Error(`The node answered ${response.status}`)
  const answers = (await response.json()) as RpcAnswer[]
  if (!Array.isArray(answers)) throw new Error('The node takes no batches')
  const of = (id: number) => {
    const answer = answers.find((candidate) => candidate.id === id)
    if (answer?.result === undefined && !isRefusal(answer?.error))
      throw new Error('The node did not say')
    return answer?.result
  }
  const code = of(0)
  if (typeof code !== 'string') throw new Error('The node did not say')
  if (code === '0x' || isDelegation(code)) return { isContract: false }
  return {
    isContract: true,
    name: decodeText(of(1)),
    symbol: decodeText(of(2)),
    decimals: decodeDecimals(of(3)),
  }
}

/** Reads an address on its own chain; throws when no endpoint answered. */
export const readContractFacts = async (
  chainId: number,
  address: string,
): Promise<ContractFacts> => {
  let failure: unknown = new Error(`Network ${chainId} is not checked`)
  for (const url of READ_ENDPOINTS[chainId] ?? [])
    try {
      return await readFrom(url, address)
    } catch (err) {
      failure = err
    }

  throw failure
}
