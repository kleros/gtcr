/**
 * @vitest-environment jsdom
 * @vitest-environment-options { "url": "https://curate.kleros.io/browse?utm_source=chatgpt.com&gclid=1", "referrer": "https://chatgpt.com/c/68a1?q=secret" }
 */
import { gunzipSync } from 'node:zlib'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { dropPageListeners } from 'test/page-listeners'
import type { AnalyticsEvent } from './analytics'

/*
 * What really leaves the browser. PostHog's own library runs here, at the
 * version package.json pins, and only the network is replaced: an upgrade
 * that sends more, stores something or asks for another address fails here,
 * before the privacy notice stops being true.
 */

const LIST = '0xba0304273a54dfec1fc7f4bccbf4b15519aecf15'
const ITEM = `0x${'ab'.repeat(32)}`
const PERSON = '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045'
const CHROME =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.7499.41 Safari/537.36'
const SAFARI =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'
/** A wallet's own browser, which names the phone's model and build. */
const WALLET =
  'Mozilla/5.0 (Linux; Android 13; SM-S918B Build/TP1A.220624.014; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/116.0.5845.172 Mobile Safari/537.36'

interface Sent {
  url: string
  body: { api_key: string; batch: Record<string, any>[] }
}

let asked: (RequestInit | undefined)[]
let sent: Sent[]
let written: string[]
let refused: boolean

const bytesOf = (body: unknown): Promise<ArrayBuffer> =>
  body instanceof Blob
    ? new Promise((resolve) => {
        const reader = new FileReader()
        reader.addEventListener('load', () =>
          resolve(reader.result as ArrayBuffer),
        )
        reader.readAsArrayBuffer(body)
      })
    : new Response(body as BodyInit).arrayBuffer()

/** What a request holds: gzipped JSON, or base64 in a closing tab's beacon. */
const decode = async (body: unknown): Promise<Sent['body']> => {
  const bytes = Buffer.from(await bytesOf(body))
  if (bytes[0] === 0x1f && bytes[1] === 0x8b)
    return JSON.parse(gunzipSync(new Uint8Array(bytes)).toString())
  const text = bytes.toString()
  const data = new URLSearchParams(text).get('data')
  return JSON.parse(data ? Buffer.from(data, 'base64').toString() : text)
}

dropPageListeners()

const setAgent = (userAgent: string) =>
  Object.defineProperty(navigator, 'userAgent', {
    value: userAgent,
    configurable: true,
  })

beforeEach(() => {
  asked = []
  sent = []
  written = []
  refused = false
  vi.resetModules()
  setAgent(CHROME)
  window.history.replaceState(null, '', '/browse?utm_source=chatgpt.com')

  const note = async (url: unknown, body: unknown) => {
    sent.push({ url: String(url), body: await decode(body) })
  }
  vi.stubGlobal('fetch', async (url: unknown, init?: RequestInit) => {
    asked.push(init)
    await note(url, init?.body)
    return Response.json({ status: 'Ok' })
  })
  Object.defineProperty(navigator, 'sendBeacon', {
    value: (url: string, body: unknown) => {
      void note(url, body)
      return true
    },
    configurable: true,
  })

  // Every way a page can leave something in the browser.
  const { setItem } = Storage.prototype
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (
    this: Storage,
    key,
    value,
  ) {
    written.push(key)
    setItem.call(this, key, value)
  })
  vi.spyOn(document, 'cookie', 'set').mockImplementation((cookie) => {
    written.push(`cookie ${cookie}`)
  })
})

const open = async () => {
  const { openSink } = await import('./event-sink')
  return openSink('phc_test', () => refused)
}
const event = (extra: Partial<AnalyticsEvent>): AnalyticsEvent => ({
  name: 'page',
  page: '/browse',
  at: Date.now(),
  ...extra,
})
/**
 * The events that left, once `count` of them have, in the order they
 * happened: each is compressed on its own, so they may leave in another.
 */
const arrived = async (count: number) => {
  const events = () => sent.flatMap(({ body }) => body.batch)
  await vi.waitFor(() => expect(events()).toHaveLength(count))
  return events().sort(
    (a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp),
  )
}

/** On every event, whatever it says. */
const COMMON = {
  token: 'phc_test',
  distinct_id: '$posthog_cookieless',
  $cookieless_mode: true,
  $process_person_profile: false,
  $host: 'curate.kleros.io',
  $lib: 'web',
  $lib_version: '1.465.1',
  $browser: 'Chrome',
  $browser_version: 143,
  $os: 'Mac OS X',
  $device_type: 'Desktop',
  $raw_user_agent: 'curate human Chrome 143 Mac OS X Desktop',
  $referring_domain: 'chatgpt.com',
  $geoip_disable: true,
  app: 'curate',
  actor: 'human',
}

describe('what leaves the browser', () => {
  it('is a page view with nothing more than this', async () => {
    const send = await open()
    const at = Date.UTC(2026, 11, 24, 12, 30)
    send(
      event({
        page: '/tcr/:chainId/:tcrAddress/:itemID',
        chain: 100,
        at,
      }),
    )

    const [view] = await arrived(1)
    expect(view).toEqual({
      uuid: expect.any(String),
      event: '$pageview',
      // When it happened, not when the library was in.
      timestamp: new Date(at).toISOString(),
      properties: {
        ...COMMON,
        chain: 100,
        $pathname: '/tcr/:chainId/:tcrAddress/:itemID',
        $current_url:
          'https://curate.kleros.io/tcr/:chainId/:tcrAddress/:itemID',
      },
    })
  })

  it('is an event with its few words', async () => {
    const send = await open()
    send(
      event({
        name: 'transaction_confirmed',
        page: '/tcr/:chainId/:tcrAddress/submit',
        chain: 1,
        kind: 'standard',
        registry: LIST,
        action: 'submit',
      }),
    )

    const [confirmed] = await arrived(1)
    expect(confirmed.event).toBe('transaction_confirmed')
    expect(confirmed.properties).toEqual({
      ...COMMON,
      chain: 1,
      kind: 'standard',
      registry: LIST,
      action: 'submit',
      $pathname: '/tcr/:chainId/:tcrAddress/submit',
      $current_url: 'https://curate.kleros.io/tcr/:chainId/:tcrAddress/submit',
    })
  })

  it('is a click in the words PostHog’s reports read', async () => {
    const send = await open()
    const clicked = [
      { label: 'Connect' },
      { destination: '/guide' },
      { destination: 'external' },
      { destination: 'https://kleros.io' },
    ]
    const at = Date.now()
    clicked.forEach((click, second) =>
      send(event({ name: 'click', click, at: at + second * 1000 })),
    )

    const clicks = await arrived(4)
    const place = {
      $pathname: '/browse',
      $current_url: 'https://curate.kleros.io/browse',
      $event_type: 'click',
    }
    expect(clicks.map((click) => click.event)).toEqual(
      clicked.map(() => '$autocapture'),
    )
    expect(clicks.map(({ properties }) => properties)).toEqual([
      {
        ...COMMON,
        ...place,
        $el_text: 'Connect',
        $elements: [{ tag_name: 'button', $el_text: 'Connect' }],
      },
      {
        ...COMMON,
        ...place,
        $elements: [{ tag_name: 'a', attr__href: '/guide' }],
      },
      {
        ...COMMON,
        ...place,
        $elements: [{ tag_name: 'a', attr__href: 'external' }],
      },
      {
        ...COMMON,
        ...place,
        $external_click_url: 'https://kleros.io',
        $elements: [{ tag_name: 'a', attr__href: 'https://kleros.io' }],
      },
    ])
  })

  // A link may load another page at once, as the landing page's all do.
  it('is on its way before the page can go', async () => {
    const send = await open()
    send(event({ name: 'click', click: { destination: '/browse' } }))

    expect(asked).toEqual([expect.objectContaining({ keepalive: true })])
  })

  it('says how the page before was read, by its route', async () => {
    const send = await open()
    const at = Date.now()
    // Both held while the library loaded: the address bar is already on
    // the second page, a person's.
    window.history.pushState(null, '', `/address/${PERSON}`)
    send(event({ page: '/browse', at }))
    send(event({ page: '/address/:address', at: at + 30_000 }))

    const [, second] = await arrived(2)
    expect(second.properties).toMatchObject({
      $prev_pageview_pathname: '/browse',
      $prev_pageview_duration: 30,
    })
    expect(JSON.stringify(sent)).not.toContain(PERSON)
  })

  it('ends with the page being left, by its route', async () => {
    const send = await open()
    window.history.pushState(null, '', `/tcr/100/${LIST}/${ITEM}?attachment=a`)
    send(event({ page: '/tcr/:chainId/:tcrAddress/:itemID', chain: 100 }))
    await arrived(1)
    window.dispatchEvent(new Event('pagehide'))

    const [, leave] = await arrived(2)
    expect(leave.event).toBe('$pageleave')
    expect(leave.properties).toMatchObject({
      ...COMMON,
      chain: 100,
      $pathname: '/tcr/:chainId/:tcrAddress/:itemID',
      $prev_pageview_pathname: '/tcr/:chainId/:tcrAddress/:itemID',
      $prev_pageview_duration: expect.any(Number),
    })
    expect(JSON.stringify(sent)).not.toContain(ITEM)
  })

  it('goes to this site’s relay, and only what the app reports', async () => {
    const send = await open()
    send(event({}))
    await arrived(1)
    // PostHog's own click tracking would send this button's text.
    const button = document.createElement('button')
    button.textContent = PERSON
    document.body.append(button)
    button.click()
    window.dispatchEvent(new Event('pagehide'))
    await arrived(2)
    // Settings and flags are asked for within the first seconds, if at all.
    await new Promise((resolve) => setTimeout(resolve, 3500))

    expect(sent.map(({ url }) => url.split('?')[0])).toEqual(
      sent.map(() => '/k7/e/'),
    )
    expect(sent.every(({ body }) => body.batch.length === 1)).toBe(true)
  })

  it('holds no campaign tag, search or referring page', async () => {
    const send = await open()
    send(event({}))
    send(event({ name: 'click', click: { label: 'Connect' } }))
    await arrived(2)

    const told = JSON.stringify(sent)
    expect(told).not.toMatch(/utm_|gclid|secret|68a1/)
  })

  it.each([
    [WALLET, 'Chrome', 116, 'Android'],
    [SAFARI, 'Mobile Safari', 17, 'iOS'],
  ])('is no more of %s than this', async (agent, browser, version, system) => {
    setAgent(agent)
    const send = await open()
    send(event({}))

    const [view] = await arrived(1)
    expect(view.properties).toEqual({
      ...COMMON,
      $browser: browser,
      $browser_version: version,
      $os: system,
      $device_type: 'Mobile',
      $raw_user_agent: `curate human ${browser} ${version} ${system} Mobile`,
      $pathname: '/browse',
      $current_url: 'https://curate.kleros.io/browse',
    })
  })

  // On one computer the two would otherwise be one visitor.
  it('calls a visit from a known bot’s browser an agent’s', async () => {
    setAgent(`${CHROME} HeadlessChrome/143.0.0.0`)
    const send = await open()
    send(event({}))

    const [view] = await arrived(1)
    expect(view.properties).toMatchObject({
      actor: 'agent',
      $raw_user_agent: 'curate agent Chrome 143 Mac OS X Desktop',
    })
  })

  it('is nothing once refused, not even as the tab closes', async () => {
    const send = await open()
    send(event({}))
    await arrived(1)

    refused = true
    send(event({ name: 'guide_opened' }))
    window.dispatchEvent(new Event('pagehide'))
    await new Promise((resolve) => setTimeout(resolve, 200))
    expect(sent).toHaveLength(1)
  })
})

describe('what stays in the browser', () => {
  it('is nothing: no cookie, and only a test entry removed at once', async () => {
    const send = await open()
    send(event({}))
    send(event({ name: 'wallet_connected', reconnected: false }))
    send(event({ name: 'click', click: { label: 'Connect' } }))
    await arrived(3)
    window.dispatchEvent(new Event('pagehide'))
    await arrived(4)

    // docs/analytics-cnil-record.md names this one entry.
    expect(written).toEqual(['__mplssupport__'])
    expect(localStorage).toHaveLength(0)
    expect(sessionStorage).toHaveLength(0)
  })
})

describe('minimise', () => {
  const raw = (name: string, properties = {}) => ({
    uuid: '1',
    event: name,
    properties: { $raw_user_agent: CHROME, ...properties },
  })

  it('drops the events of PostHog’s nobody asked for', async () => {
    const { minimise } = await import('./event-sink')
    for (const name of ['$web_vitals', '$exception', '$$heatmap', '$set'])
      expect(minimise(raw(name))).toBeNull()
    expect(minimise(raw('$pageleave'))).not.toBeNull()
  })

  it('drops a property it was not told of', async () => {
    const { minimise } = await import('./event-sink')
    const kept = minimise({
      ...raw('$pageview', {
        $session_id: 'a',
        $screen_width: 1,
        $timezone: 'Europe/Madrid',
        $referrer: 'https://chatgpt.com/c/1',
        title: 'My entry',
        newInTheNextRelease: PERSON,
      }),
      $set: { email: 'a@b.test' },
      $set_once: { $initial_referrer: 'x' },
    })

    expect(Object.keys(kept ?? {})).toEqual([
      'uuid',
      'event',
      'timestamp',
      'properties',
    ])
    expect(JSON.stringify(kept)).not.toMatch(
      /session|screen|Madrid|\/c\/1|My entry|0xd8|b\.test|initial/,
    )
  })
})
