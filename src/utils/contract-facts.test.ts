import { encodeAbiParameters, stringToHex } from 'viem'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  READ_ENDPOINTS,
  decodeDecimals,
  decodeText,
  readContractFacts,
} from './contract-facts'

const ADDRESS = '0x66260C69d03837016d88c9877e61e08Ef74C59F2'
const text = (value: string) =>
  encodeAbiParameters([{ type: 'string' }], [value])
const uint = (value: number) =>
  encodeAbiParameters([{ type: 'uint256' }], [BigInt(value)])

/** One node's answers, by request id: code, name, symbol, decimals. */
const node = (...results: unknown[]) =>
  new Response(
    JSON.stringify(
      results.map((result, id) =>
        result === undefined
          ? { jsonrpc: '2.0', id, error: { code: 3, message: 'reverted' } }
          : { jsonrpc: '2.0', id, result },
      ),
    ),
  )

const fetchMock = vi.fn<typeof fetch>()
beforeEach(() => vi.stubGlobal('fetch', fetchMock))

describe('decodeText', () => {
  it('reads a string and an early token’s bytes32 alike', () => {
    expect(decodeText(text('USD Coin'))).toBe('USD Coin')
    expect(decodeText(stringToHex('MKR', { size: 32 }))).toBe('MKR')
  })

  it.each([
    undefined,
    null,
    '0x',
    '0x12',
    12,
    text(''),
    `0x${'ff'.repeat(40)}`,
  ])('has nothing to say about %j', (data) =>
    expect(decodeText(data)).toBeUndefined(),
  )
})

describe('decodeDecimals', () => {
  it('reads one word, up to a uint8', () => {
    expect(decodeDecimals(uint(18))).toBe(18)
    expect(decodeDecimals(uint(0))).toBe(0)
    expect(decodeDecimals(uint(256))).toBeUndefined()
    expect(decodeDecimals('0x')).toBeUndefined()
    expect(decodeDecimals(undefined)).toBeUndefined()
  })
})

describe('readContractFacts', () => {
  it('asks for the code, name, symbol and decimals in one request', async () => {
    fetchMock.mockResolvedValue(
      node('0x6080', text('Dai'), text('DAI'), uint(18)),
    )
    await expect(readContractFacts(1, ADDRESS)).resolves.toEqual({
      isContract: true,
      name: 'Dai',
      symbol: 'DAI',
      decimals: 18,
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe(READ_ENDPOINTS[1][0])
    const calls = JSON.parse(String(init?.body))
    expect(calls).toHaveLength(4)
    expect(calls[0].params[0]).toBe(ADDRESS)
  })

  it('asks the next node when one is too busy to say, not calling it a nameless token', async () => {
    const busy = [
      { jsonrpc: '2.0', id: 0, result: '0x6080' },
      ...[1, 2, 3].map((id) => ({
        jsonrpc: '2.0',
        id,
        error: { code: -32005, message: 'rate limit exceeded' },
      })),
    ]
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify(busy)))
      .mockResolvedValueOnce(node('0x6080', text('Dai'), text('DAI'), uint(18)))
    await expect(readContractFacts(1, ADDRESS)).resolves.toMatchObject({
      name: 'Dai',
    })
    fetchMock.mockImplementation(async () => new Response(JSON.stringify(busy)))
    await expect(readContractFacts(1, ADDRESS)).rejects.toThrow()
  })

  it('leaves out what a contract that is no token does not answer', async () => {
    fetchMock.mockResolvedValue(node('0x6080', undefined, '0x', undefined))
    await expect(readContractFacts(1, ADDRESS)).resolves.toEqual({
      isContract: true,
      name: undefined,
      symbol: undefined,
      decimals: undefined,
    })
  })

  it.each([
    ['an address with no code', '0x'],
    ['a wallet that delegates (EIP-7702)', `0xef0100${'ab'.repeat(20)}`],
  ])('does not call %s a contract', async (_, code) => {
    fetchMock.mockResolvedValue(node(code, '0x', '0x', '0x'))
    await expect(readContractFacts(1, ADDRESS)).resolves.toEqual({
      isContract: false,
    })
  })

  it('goes on to the next endpoint when one fails', async () => {
    fetchMock
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(node('0x6080', text('Dai'), text('DAI'), uint(18)))
    await expect(readContractFacts(1, ADDRESS)).resolves.toMatchObject({
      symbol: 'DAI',
    })
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(
      READ_ENDPOINTS[1].slice(0, 2),
    )
  })

  it('never reads a node that did not say as "no contract"', async () => {
    fetchMock.mockImplementation(async () => node(undefined, '0x', '0x', '0x'))
    await expect(readContractFacts(1, ADDRESS)).rejects.toThrow()
  })

  it('throws for a chain it has no endpoint for, asking nobody', async () => {
    await expect(readContractFacts(987_654, ADDRESS)).rejects.toThrow()
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('READ_ENDPOINTS', () => {
  it('holds only https addresses with no key in them', () => {
    for (const urls of Object.values(READ_ENDPOINTS)) {
      expect(urls.length).toBeGreaterThan(0)
      for (const url of urls) {
        expect(new URL(url).protocol).toBe('https:')
        expect(url).not.toMatch(/[?&=]|[0-9a-f]{20}/i)
      }
    }
  })
})
