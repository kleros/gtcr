import {
  ANALYTICS_HOSTS,
  APP,
  INGESTION,
  UNKNOWN_PAGE,
  asksNotToBeTracked,
  placeOf,
} from '../../src/utils/analytics-privacy.ts'

/*
 * Counts what AI agents read. Most run no JavaScript, so the browser's
 * analytics never sees them: here each read of a page or of an agent file
 * (llms.txt, SKILL.md…) is sent to PostHog as its $http_log event, which
 * PostHog then names by user agent. The answer is not held up or changed.
 *
 * Netlify runs it only for what the config below lets through: AI agents,
 * AI crawlers, scripts, and whatever names itself unclearly or not at all.
 * What may be a person's browser among the unclear ones is left out, and no IP
 * address is sent, not even an agent's. docs/analytics.md says how to check
 * the gate and when to narrow it.
 */

declare const Netlify: { env: { get(name: string): string | undefined } }

/** A header is as long as its sender likes. */
const MAX_HEADER = 300
/** PostHog cuts a longer id. */
const MAX_ID = 200
const TIMEOUT_MS = 5000

const agentLog = (
  { headers, method, url }: Request,
  context: { waitUntil(work: Promise<unknown>): void },
): void => {
  const key = Netlify.env.get('REACT_APP_POSTHOG_KEY')?.trim()
  const { hostname, pathname } = new URL(url)
  const { page, chain, registry } = placeOf(pathname)
  if (!key || !ANALYTICS_HOSTS.includes(hostname) || page === UNKNOWN_PAGE)
    return
  if (asksNotToBeTracked(headers)) return

  const header = (name: string) =>
    (headers.get(name) ?? '').slice(0, MAX_HEADER)
  const category = header('netlify-agent-category')
  const accept = header('accept')
  const signed = headers.has('signature-agent')
  // Netlify does not know what this is, and it asks for the page as a browser
  // does (the second way is for those too old for the first): a person may be
  // using it. "tooling;general" is no surer: it is any name with "bot" in it,
  // and Cubot makes phones. A browser counts itself (src/utils/analytics.ts),
  // and there they can say no.
  const isProgram =
    signed || /^(?:ai-agent|crawler|tooling;custom-code)/.test(category)
  const asksAsABrowser =
    headers.get('sec-fetch-mode') === 'navigate' ||
    accept.includes('application/xhtml+xml')
  if (!isProgram && asksAsABrowser) return

  const userAgent = header('user-agent')
  context.waitUntil(
    fetch(`${INGESTION}/i/v0/e/`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        api_key: key,
        event: '$http_log',
        // One id for each kind of agent, so "unique" counts kinds.
        distinct_id: `http_log_${userAgent}`.slice(0, MAX_ID),
        properties: {
          app: APP,
          actor: 'agent',
          $raw_user_agent: userAgent,
          $host: hostname,
          $pathname: page,
          $current_url: `https://${hostname}${page}`,
          method,
          accept,
          agent_category: category,
          // Said, not checked: anyone can send the header.
          signature_agent_present: signed,
          chain,
          registry,
          $process_person_profile: false,
          // Without these PostHog would note this server's address and place.
          $ip: '0.0.0.0',
          $geoip_disable: true,
        },
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    }).catch(() => undefined),
  )
}

export default agentLog

export const config = {
  path: '/*',
  excludedPath: '/assets/*',
  method: 'GET',
  header: {
    'netlify-agent-category':
      '^(ai-agent|crawler;ai|tooling(;(custom-code|general))?$|other|none)',
  },
  onError: 'bypass',
}
