/*
 * What analytics may know about a visit, decided in one place for the
 * browser (analytics.ts, event-sink.ts) and the edge functions
 * (netlify/edge-functions). Pages are counted by route, never by the
 * address or entry in their URL; a button is named by its words, without
 * addresses, file names or figures. docs/analytics-cnil-record.md says why,
 * rule by rule.
 *
 * The edge functions run on Deno, so this file imports nothing.
 */

/** Where visits count: not on a preview, a fork, a local run or in a test. */
export const ANALYTICS_HOSTS = ['curate.kleros.io', 'curate.kleros.builders']

/** This app's name in the analytics project every Kleros site shares. */
export const APP = 'curate'

/**
 * Where the browser posts its events: this site, which passes them on
 * (netlify/edge-functions/event-relay.ts).
 */
export const RELAY_PATH = '/k7'

/** Where events are taken in: PostHog's EU cloud, in Frankfurt. */
export const INGESTION = 'https://eu.i.posthog.com'

/**
 * On anything whose clicks are never reported: a wallet's address or
 * balance, and what a person typed or picked. It is the class PostHog itself
 * honours, so it holds for its session replay too, should that ever come.
 */
export const PRIVATE_CLASS = 'ph-no-capture'

/** The router's paths (src/bootstrap/app-router.tsx) and the landing page. */
const PAGES = [
  '/',
  '/landing',
  '/browse',
  '/guide',
  '/privacy',
  '/launch/:chainId',
  '/factory/:chainId',
  '/factory-permanent/:chainId',
  '/address/:address',
  '/tcr/:chainId/:tcrAddress/submit',
  '/tcr/:chainId/:tcrAddress/:itemID',
  '/tcr/:chainId/:tcrAddress',
]

/** The parameters worth keeping. Any other is matched and forgotten. */
const PARAMETERS: Record<string, string> = {
  ':chainId': String.raw`(?<chain>\d{1,10})`,
  ':tcrAddress': '(?<registry>0x[0-9a-f]{40})',
}

const ROUTES = PAGES.map((page) => ({
  page,
  path: new RegExp(
    `^${page.replace(/:\w+/g, (name) => PARAMETERS[name] ?? '[^/]+')}/?$`,
    'i',
  ),
}))

/** What agents read, by the path they ask for (public/, public/_redirects). */
const AGENT_FILES = new Set([
  '/llms.txt',
  '/.well-known/llms.txt',
  '/llms-full.txt',
  '/curate-agent-context.md',
  '/agent',
  '/agent.txt',
  '/agent-context',
  '/skills',
])
/** Named, so that a word someone makes up after /skills/ is not kept. */
const SKILL_FILE =
  /^\/skills\/(?:kleros-curate|feedback)(?:\/[a-z-]+)*(?:\.md)?$/i

/** A path that is neither a page nor an agent file. */
export const UNKNOWN_PAGE = '/unknown'

export interface Place {
  /** The page's route, such as /address/:address, or an agent file's path. */
  page: string
  chain?: number
  /** The list's contract, in lower case. */
  registry?: string
}

export const placeOf = (pathname: string): Place => {
  if (AGENT_FILES.has(pathname) || SKILL_FILE.test(pathname))
    return { page: pathname }
  for (const { page, path } of ROUTES) {
    const match = path.exec(pathname)
    if (!match) continue
    const { chain, registry } = match.groups ?? {}
    return {
      page,
      ...(chain && { chain: Number(chain) }),
      ...(registry && { registry: registry.toLowerCase() }),
    }
  }
  return { page: UNKNOWN_PAGE }
}

/** Kleros's own sites, the only others a link may name. */
const OWN_SITE = /(?:^|\.)kleros\.(?:io|builders|link)$/

/**
 * Where a link leads: the route on this site, the host on another of
 * Kleros's. Anyone else's site is only said to be one: an entry links to its
 * own website, and that name would tell which entry was being read. A link
 * that opens no page (mailto:, blob:) says what kind it is.
 */
export const destinationOf = (href: string, from: string): string => {
  try {
    const url = new URL(href, from)
    if (!/^https?:$/.test(url.protocol)) return url.protocol
    if (url.origin === new URL(from).origin) return placeOf(url.pathname).page
    return OWN_SITE.test(url.hostname) ? url.origin : 'external'
  } catch {
    return UNKNOWN_PAGE
  }
}

/** The site a visit came from: its host, never the page it was on. */
export const referrerHost = (referrer: string): string | undefined => {
  try {
    return new URL(referrer).hostname || undefined
  } catch {
    return undefined
  }
}

/** Whether a request carries Do Not Track or Global Privacy Control. */
export const asksNotToBeTracked = (headers: Headers): boolean =>
  headers.get('dnt') === '1' || headers.get('sec-gpc') === '1'

const LABEL_MAX = 60
/** A hash or an id, whatever its format. No word of the app is this long. */
const ID_LENGTH = 24
/**
 * An address (whole or shortened, 0x12…ab), an email, or anything with a
 * dot and an ending: a file, a site or an ENS name.
 */
const NAMING_WORD = /0x|@|\w(?:…|\.{3})\w|\.[a-z]{2,}/i

/**
 * A button's words, without those that could tell who pressed it or what it
 * is worth to them: a word that names something becomes *, a figure #.
 */
export const cleanLabel = (text: string): string =>
  text
    .trim()
    .split(/\s+/)
    .map((word) =>
      word.length > ID_LENGTH || NAMING_WORD.test(word)
        ? '*'
        : word.replace(/\d+(?:[.,]\d+)*/g, '#'),
    )
    .join(' ')
    .slice(0, LABEL_MAX)
