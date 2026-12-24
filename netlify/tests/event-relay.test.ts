import { beforeEach, describe, expect, it, vi } from 'vitest'
import relay, { config, cutAddress } from '../edge-functions/event-relay.ts'

/*
 * The relay is what keeps a visitor's IP address, cookies and headers from
 * the analytics service: these tests read what it passes on, not only that
 * it does.
 */

const send = vi.fn<typeof fetch>()
let key: string | undefined

beforeEach(() => {
  key = 'phc_test'
  vi.stubGlobal('Netlify', { env: { get: () => key } })
  send.mockImplementation(async () =>
    Response.json({ status: 'Ok' }, { headers: { 'set-cookie': 'ph=1' } }),
  )
  vi.stubGlobal('fetch', send)
})

const event = 'gzipped event'
const post = (
  url = 'https://curate.kleros.io/k7/e/?compression=gzip-js&ver=1.465.1',
  headers: Record<string, string> = {},
  body: string = event,
) =>
  new Request(url, {
    method: 'POST',
    headers: {
      origin: 'https://curate.kleros.io',
      'content-type': 'text/plain',
      'cf-connecting-ip': '203.0.113.77',
      cookie: 'session=secret',
      referer: 'https://curate.kleros.io/address/0x1234',
      'user-agent': 'Mozilla/5.0 Chrome/143.0.7499.41',
      ...headers,
    },
    body,
  })
const context = { ip: '198.51.100.9' }

/** What went out: where to, with which headers, holding what. */
const passedOn = () => {
  const [url, init] = send.mock.calls[0]
  return {
    url,
    headers: init?.headers,
    body: new TextDecoder().decode(init?.body as ArrayBuffer),
  }
}

describe('the event relay', () => {
  it('is where the browser posts its events', () => {
    expect(config).toEqual({ path: '/k7/*', method: 'POST' })
  })

  it('passes an event on with a cut address and nothing else', async () => {
    const answer = await relay(post(), context)

    expect(send).toHaveBeenCalledTimes(1)
    expect(passedOn()).toEqual({
      url: 'https://eu.i.posthog.com/e/?compression=gzip-js&ver=1.465.1',
      headers: {
        'content-type': 'text/plain',
        'x-forwarded-for': '203.0.113.0',
      },
      body: event,
    })
    expect(answer.status).toBe(200)
    expect(await answer.json()).toEqual({ status: 'Ok' })
    expect(Object.fromEntries(answer.headers)).toEqual({
      'cache-control': 'no-store',
      'content-type': 'application/json',
    })
  })

  it('uses the address Netlify sees when Cloudflare names none', async () => {
    const request = post()
    request.headers.delete('cf-connecting-ip')
    await relay(request, context)

    expect(passedOn().headers).toMatchObject({
      'x-forwarded-for': '198.51.100.0',
    })
  })

  it('answers on the other domain too', async () => {
    const answer = await relay(
      post('https://curate.kleros.builders/k7/e/', {
        origin: 'https://curate.kleros.builders',
      }),
      context,
    )
    expect(answer.status).toBe(200)
  })

  it.each([
    ['another path', post('https://curate.kleros.io/k7/s/')],
    ['a path meant to climb', post('https://curate.kleros.io/k7/e/../flags/')],
    [
      'a deploy preview',
      post('https://deploy-preview-1--curate.netlify.app/k7/e/', {
        origin: 'https://deploy-preview-1--curate.netlify.app',
      }),
    ],
    ['another site’s page', post(undefined, { origin: 'https://evil.test' })],
    ['a page with no origin', post(undefined, { origin: 'null' })],
  ])('refuses %s', async (_, request) => {
    const answer = await relay(request, context)

    expect(answer.status).toBe(404)
    expect(send).not.toHaveBeenCalled()
  })

  // A tab opened before the key was taken away still posts.
  it.each([undefined, '', ' '])(
    'passes nothing on without a key',
    async (none) => {
      key = none
      const answer = await relay(post(), context)

      expect(answer.status).toBe(404)
      expect(send).not.toHaveBeenCalled()
    },
  )

  it.each(['dnt', 'sec-gpc'])('keeps an event sent with %s', async (signal) => {
    const answer = await relay(post(undefined, { [signal]: '1' }), context)

    expect(answer.status).toBe(200)
    expect(send).not.toHaveBeenCalled()
  })

  it('refuses more than events ever weigh, announced or not', async () => {
    const announced = post(undefined, { 'content-length': '70000' })
    expect((await relay(announced, context)).status).toBe(413)

    const silent = post(undefined, {}, 'x'.repeat(70_000))
    expect((await relay(silent, context)).status).toBe(413)
    expect(send).not.toHaveBeenCalled()
  })

  it('stops reading what has no end', async () => {
    let sent = 0
    const endless = new Request(post().url, {
      method: 'POST',
      headers: { origin: 'https://curate.kleros.io' },
      body: new ReadableStream({
        pull(stream) {
          sent += 1
          stream.enqueue(new Uint8Array(16 * 1024))
        },
      }),
      duplex: 'half',
    } as RequestInit)

    expect((await relay(endless, context)).status).toBe(413)
    expect(sent).toBeLessThan(10)
  })

  it('passes a refusal back, so the client does not try for ever', async () => {
    send.mockImplementation(async () => new Response('bad', { status: 400 }))
    const answer = await relay(post(), context)

    expect(answer.status).toBe(400)
    expect(await answer.text()).toBe('bad')
  })

  it('takes an empty answer, as a closing tab’s beacon gets', async () => {
    send.mockImplementation(async () => new Response(null, { status: 204 }))
    expect((await relay(post(), context)).status).toBe(204)
  })

  it('says so when the service cannot be reached', async () => {
    send.mockImplementation(() => Promise.reject(new Error('offline')))
    expect((await relay(post(), context)).status).toBe(502)
  })
})

describe('cutAddress', () => {
  it.each([
    ['203.0.113.77', '203.0.113.0'],
    ['::ffff:203.0.113.77', '203.0.113.0'],
    ['2001:db8:85a3:8d3:1319:8a2e:370:7348', '2001:db8:85a3::'],
    ['2a02:9130:80aa:1::1', '2a02:9130:80aa::'],
    ['2001:db8::1', '2001:db8:0::'],
    ['::1', '0:0:0::'],
    // Not an address: nothing of it is passed on.
    ['', '0.0.0.0'],
    ['unknown', '0.0.0.0'],
  ])('cuts %s to %s', (ip, cut) => {
    expect(cutAddress(ip)).toBe(cut)
  })
})
