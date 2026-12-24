import {
  networkIdOf,
  parseRichAddress,
  shortNetworkName,
} from 'utils/rich-address'

/*
 * How a row names an entry from its fields, shared by the profile and the
 * site search (no other imports, so the app bar can carry it).
 */

/**
 * What names an entry in a row: a text value ("Binance · Hot Wallet 34"), or
 * an address shown short, with the network a rich address lives on.
 */
export interface EntryName {
  text: string
  /** The name is an address: set in mono, the full value in `fields`. */
  address?: boolean
  /** The whole address `text` shortens, when the name is one. */
  value?: string
  /** The network of a rich address ("Polygon", "Ethereum"). */
  network?: string
  /** Its CAIP-2 id ("eip155:137"). */
  networkId?: string
  /**
   * The EVM chain a rich address names (eip155); null for a rich address on
   * any other network. Absent for a plain address, which lives on the
   * entry's own chain.
   */
  chainId?: number | null
  /**
   * The title of the list that address is, when the registry index knows
   * it: an entry of a list of lists (Verified Registries) is itself a list.
   */
  list?: string
}

export interface EntryProp {
  label: string
  value: string
  type: string
  identifier: boolean
}

/** Field types that cannot name an entry in a line of text. */
const PICTURE_TYPES = new Set(['image', 'file'])
const TEXT_TYPES = new Set(['text', 'long text'])

export const oneLine = (value: unknown): string =>
  typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''

const isIpfs = (value: string) =>
  value.startsWith('/ipfs/') || value.startsWith('ipfs://')

/** "0x5512…7f3e"; a value short enough to read stays whole. */
export const shortValue = (value: string) =>
  value.length > 14 ? `${value.slice(0, 6)}…${value.slice(-4)}` : value

/** "-", "n/a", "...": what people type into a required field they leave out. */
const isBlank = (value: string) =>
  !/[\p{L}\p{N}]/u.test(value) || /^(n\/a|none|null|undefined)$/i.test(value)

/**
 * A commit hash, a public key, an IPFS CID, a bare number: it identifies an
 * entry to a machine and names it to nobody. Seven characters is git's short
 * hash; a digit is asked for so a word such as "defaced" stays a name.
 */
const isHash = (value: string) =>
  (/^(0x)?[0-9a-f]{7,}$/i.test(value) && /\d/.test(value)) ||
  /^\d+$/.test(value) ||
  /^(Qm[1-9A-HJ-NP-Za-km-z]{44}|baf[a-z2-7]{50,})$/.test(value)

/**
 * How well a column names its entry, by what the column is called: a name,
 * a title or a tag first, then a symbol; anything else ("Blockchain",
 * "Author", "Version") only when the list asks for neither.
 */
const labelRank = (label: string) =>
  /\b(name|title|tag)\b/i.test(label)
    ? 0
    : /\b(symbol|ticker)\b/i.test(label)
      ? 1
      : 2

/** "github.com/kleros/atq", from a link: its host and path. */
export const linkText = (value: string): string =>
  value
    .replace(/^https?:\/\/(www\.)?/i, '')
    .replace(/[?#].*$/, '')
    .replace(/\.git$/i, '')
    .replace(/\/+$/, '')

/** A repository by the name GitHub itself gives it: "kleros/atq". */
const repositoryName = (link: string): string | undefined =>
  /^github\.com\/([\w.-]+\/[\w.-]+)$/i.exec(linkText(link))?.[1]

/** A text's letters and digits alone: "PT-apyUSD" and "PT apyUSD" are one. */
const lettersOf = (value: string) =>
  value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')

const byLabel = (a: EntryProp, b: EntryProp) =>
  a.label.localeCompare(b.label, 'en')

/**
 * The entry's name, from its identifying columns: up to two of its texts
 * ("Uniswap · Universal Router V2.1.2"), the ones a list calls a name first,
 * in label order, since the indexer returns an entry's fields in no column
 * order; a text that names nothing (a dash, a commit hash) is passed over.
 * Else a link's own address, a GitHub repository by its name there
 * ("kleros/atq"), an address shown short with its network, or a hash shown
 * short; else the first value that is not a picture. Never an image or a file: on some lists the only picture
 * is a proof screenshot, which names nothing.
 */
export const nameEntry = (
  props: EntryProp[],
): { entry?: EntryName; fields?: string[] } => {
  const usable = props.filter(
    (prop) =>
      prop.value &&
      !isBlank(prop.value) &&
      !PICTURE_TYPES.has(prop.type) &&
      !isIpfs(prop.value),
  )
  const identifiers = usable.filter((prop) => prop.identifier)
  const fields =
    identifiers.length > 0
      ? identifiers.map((prop) => `${prop.label}: ${prop.value}`)
      : undefined
  const texts = identifiers.filter(
    (prop) => TEXT_TYPES.has(prop.type) && !isHash(prop.value),
  )
  const names = texts.filter((prop) => labelRank(prop.label) < 2)
  const said = (names.length > 0 ? names : texts)
    .sort((a, b) => labelRank(a.label) - labelRank(b.label) || byLabel(a, b))
    .map((prop) =>
      /^https?:\/\//i.test(prop.value) ? linkText(prop.value) : prop.value,
    )
    // Two columns can say the same thing ("PT apyUSD" and "PT-apyUSD"): once
    // is enough.
    .filter(
      (value, index, all) =>
        all.findIndex((other) => lettersOf(other) === lettersOf(value)) ===
        index,
    )
  if (said.length > 0)
    return { entry: { text: said.slice(0, 2).join(' · ') }, fields }
  const link = identifiers.find((prop) => prop.type === 'link')
  if (link)
    return {
      entry: { text: repositoryName(link.value) ?? linkText(link.value) },
      fields,
    }
  const [first] = identifiers.length > 0 ? identifiers : usable
  if (!first) return {}
  if (first.type === 'rich address') {
    const rich = parseRichAddress(first.value)
    // A network this app does not know still names the address itself.
    const address = rich?.address ?? first.value.split(':').pop() ?? ''
    if (address)
      return {
        entry: {
          text: shortValue(address),
          address: true,
          value: address,
          network: rich ? shortNetworkName(rich.reference.name) : undefined,
          networkId: rich ? networkIdOf(rich.reference) : undefined,
          chainId:
            rich?.reference.namespaceId === 'eip155'
              ? Number(rich.reference.id)
              : null,
        },
        fields,
      }
  }
  if (first.type === 'address' || /^0x[0-9a-fA-F]{40}$/.test(first.value))
    return {
      entry: {
        text: shortValue(first.value),
        address: true,
        value: first.value,
      },
      fields,
    }
  if (isHash(first.value))
    return {
      entry: {
        text: shortValue(first.value),
        address: true,
        value: first.value,
      },
      fields,
    }
  return { entry: { text: first.value }, fields }
}

/** What a row says about an entry: its name, the address it is about, its logo. */
export interface EntryLine {
  /** Absent when the entry's fields have not been read. */
  name?: EntryName
  /** The address behind a name in words, short, with its network. */
  address?: {
    text: string
    value: string
    network?: string
    networkId?: string
  }
  /** Its own logo (an IPFS path or a link), as the list stores it. */
  picture?: string
  /** Every identifying field in full, "Label: value". */
  fields?: string[]
}

/**
 * An image column that holds the entry's own picture. A list can also ask
 * for a proof (a screenshot, a scan): at a row's size that shows nothing, so
 * the column has to say it is a logo.
 */
const LOGO_LABEL = /\b(logo|icon|thumb\w*|avatar|picture)\b/i
export const isLogoLabel = (label?: unknown): boolean =>
  typeof label === 'string' && LOGO_LABEL.test(label)

/**
 * An image column that holds a proof (a screenshot, a scan) rather than the
 * entry's own picture: at the size of a row it shows nothing, and it can be
 * megabytes.
 */
const PROOF_LABEL = /\b(proof|screenshot|evidence|scan)\b/i
export const isProofLabel = (label?: unknown): boolean =>
  typeof label === 'string' && PROOF_LABEL.test(label)

/** Everything a row shows of an entry, from its fields. */
export const describeEntry = (props: EntryProp[]): EntryLine | undefined => {
  const { entry: name, fields } = nameEntry(props)
  const picture = props.find(
    (prop) => prop.type === 'image' && isLogoLabel(prop.label) && prop.value,
  )?.value
  // An entry its own address names has nothing left to say under it.
  const at = name?.address
    ? undefined
    : props.find((prop) => /address$/i.test(prop.type) && prop.value)
  const rich = at && parseRichAddress(at.value)
  const whole = rich?.address ?? at?.value.split(':').pop()
  const line: EntryLine = {
    name,
    address: whole
      ? {
          text: shortValue(whole),
          value: whole,
          network: rich ? shortNetworkName(rich.reference.name) : undefined,
          networkId: rich ? networkIdOf(rich.reference) : undefined,
        }
      : undefined,
    picture,
    fields,
  }
  return name || picture ? line : undefined
}
