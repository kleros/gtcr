/*
 * Who reads a list outside Curate: the reason an entry on it is worth a
 * deposit. A list is only as useful as the places that show it, so its own
 * page, Browse and the home page say so.
 *
 * Each reader stands on a public source, linked from its name: the reader's
 * own pages where they say it, else the Kleros documentation. Nothing goes
 * in here from memory. A list that is not named simply shows no readers.
 */

export interface ListReader {
  name: string
  /** What it does with the list's entries: "shows the names on its pages". */
  use: string
  /** The page that says so. */
  source: string
}

interface ReadList {
  chainId: number
  /** Lowercase. */
  address: string
  /** Its name in the monthly reward files (pages/dashboard/rewards.ts). */
  rewardsName?: string
  readers: ListReader[]
}

/** The documentation's table of the lists' consumers. */
export const READERS_DOCS =
  'https://docs.kleros.io/developers/products/curate/registries'

const SNAP = 'https://snaps.metamask.io/snap/npm/kleros/scout-snap/'

export const READ_LISTS: ReadList[] = [
  {
    // Address Tags
    chainId: 100,
    address: '0x66260c69d03837016d88c9877e61e08ef74c59f2',
    rewardsName: 'Address Tags',
    readers: [
      {
        name: 'Etherscan',
        use: 'shows the names on contract pages',
        source: READERS_DOCS,
      },
      {
        name: 'Blockscout',
        use: 'shows the names on address pages',
        source: 'https://docs.blockscout.com/about/partners-and-integrations',
      },
      {
        name: 'MetaMask',
        use: 'names the contract before you sign, with the Kleros Scout Snap',
        source: SNAP,
      },
    ],
  },
  {
    // Ledger Contract Domain Name registry v2
    chainId: 100,
    address: '0x957a53a994860be4750810131d9c876b2f52d6e1',
    rewardsName: 'Domains',
    readers: [
      {
        name: 'Ledger',
        use: 'imports the domains into its list of known apps',
        source:
          'https://github.com/LedgerHQ/web3allowlist/blob/main/kleros_cdn_to_github.py',
      },
      {
        name: 'Etherscan',
        use: 'shows the domain on contract pages',
        source: READERS_DOCS,
      },
      {
        name: 'MetaMask',
        use: 'checks the site against the contract, with the Kleros Scout Snap',
        source: SNAP,
      },
    ],
  },
  {
    // Kleros Tokens
    chainId: 100,
    address: '0xee1502e29795ef6c2d60f8d7120596abe3bad990',
    rewardsName: 'Kleros Tokens',
    readers: [
      {
        name: 'MetaMask',
        use: 'shows token details',
        source: READERS_DOCS,
      },
      {
        name: 'Ledger Live',
        use: 'shows token details',
        source: READERS_DOCS,
      },
      {
        name: 'Uniswap',
        use: 'offers it as a token list',
        source: READERS_DOCS,
      },
    ],
  },
  {
    // Address Tags Query (ATQ) Registry
    chainId: 100,
    address: '0xae6aaed5434244be3699c56e7ebc828194f26dc3',
    rewardsName: 'atq',
    readers: [],
  },
]

const find = (chainId: number | null | undefined, address: string) =>
  READ_LISTS.find(
    (list) =>
      list.chainId === chainId && list.address === address.toLowerCase(),
  )

/** The products that read a list; none when nothing is known. */
export const readersOf = (
  chainId: number | null | undefined,
  address: string,
): ListReader[] => find(chainId, address)?.readers ?? []

/** The list's name in the monthly reward files. */
export const rewardsNameOf = (
  chainId: number | null | undefined,
  address: string,
): string | undefined => find(chainId, address)?.rewardsName

/** "Etherscan, Blockscout and MetaMask" */
export const readerNames = (readers: { name: string }[]): string => {
  const names = readers.map(({ name }) => name)
  return names.length < 2
    ? (names[0] ?? '')
    : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}
