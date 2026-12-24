import {
  ANALYTICS_HOSTS,
  INGESTION,
  RELAY_PATH,
  asksNotToBeTracked,
  referrerHost,
} from '../../src/utils/analytics-privacy.ts'

/*
 * Passes the browser's events (src/utils/event-sink.ts) on to PostHog, from
 * this site's own address. PostHog works a visitor's id for the day out of
 * the IP address it is given, and the audience measurement exemption asks for
 * at least the last byte to be removed (docs/analytics-cnil-record.md): this
 * is the one place it can be done first. Cookies and the browser's other
 * headers go no further than here, and without a key nothing does: taking the
 * key away stops the tabs still open.
 */

declare const Netlify: { env: { get(name: string): string | undefined } }

/** Far more than an event, or a batch of them, ever weighs. */
const MAX_BYTES = 64 * 1024
const TIMEOUT_MS = 10_000

const refuse = (status: number) => new Response(null, { status })

/** An address without its end: the first 24 bits of IPv4, 48 of IPv6. */
export const cutAddress = (ip: string): string => {
  const v4 = /^(?:::ffff:)?(\d+\.\d+\.\d+)\.\d+$/i.exec(ip)
  if (v4) return `${v4[1]}.0`
  if (!ip.includes(':')) return '0.0.0.0'
  // A run of zeros is written "::": what comes before it is the start.
  const start = ip.split('::')[0].split(':').filter(Boolean)
  return `${[...start, '0', '0', '0'].slice(0, 3).join(':')}::`
}

const eventRelay = async (
  request: Request,
  context: { ip: string },
): Promise<Response> => {
  const { hostname, pathname, search } = new URL(request.url)
  const { headers } = request
  // Only this site's own pages, and only to the one place events go.
  if (
    !Netlify.env.get('REACT_APP_POSTHOG_KEY')?.trim() ||
    pathname !== `${RELAY_PATH}/e/` ||
    !ANALYTICS_HOSTS.includes(hostname) ||
    referrerHost(headers.get('origin') ?? '') !== hostname
  )
    return refuse(404)
  // The app asks the browser this too, but an extension or a proxy may add
  // only the header: the event ends here. PostHog's client would send it
  // again if the answer were 204.
  if (asksNotToBeTracked(headers)) return new Response(null, { status: 200 })
  if (Number(headers.get('content-length')) > MAX_BYTES) return refuse(413)
  // Not every request says its length: count it as it comes in, and stop.
  const parts: Uint8Array<ArrayBuffer>[] = []
  let size = 0
  for await (const part of request.body ?? []) {
    size += part.byteLength
    if (size > MAX_BYTES) return refuse(413)
    parts.push(part)
  }
  const body = await new Blob(parts).arrayBuffer()

  try {
    const answer = await fetch(`${INGESTION}/e/${search}`, {
      method: 'POST',
      headers: {
        'content-type': headers.get('content-type') ?? 'text/plain',
        // Netlify sees Cloudflare's address, which names the visitor's here.
        'x-forwarded-for': cutAddress(
          headers.get('cf-connecting-ip') ?? context.ip,
        ),
      },
      body,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    return new Response(answer.body, {
      status: answer.status,
      headers: {
        'content-type': answer.headers.get('content-type') ?? 'text/plain',
        'cache-control': 'no-store',
      },
    })
  } catch {
    return refuse(502) // PostHog's client tries again later.
  }
}

export default eventRelay

export const config = { path: `${RELAY_PATH}/*`, method: 'POST' }
