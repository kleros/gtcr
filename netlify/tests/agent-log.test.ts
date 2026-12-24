import { beforeEach, describe, expect, it, vi } from 'vitest'
import agentLog, { config } from '../edge-functions/agent-log.ts'
import signedLog, {
  config as signedConfig,
} from '../edge-functions/agent-log-signed.ts'

/*
 * The agent log must name the agents and must not touch people: the gate is
 * checked against every category Netlify documents, and what is sent against
 * the exact event.
 */

const CLAUDE_CODE =
  'Claude-User (claude-code/2.1.309; +https://support.anthropic.com/)'
const CHROME =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36'
const PERSON = '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045'

const send = vi.fn<typeof fetch>()
let key: string | undefined

beforeEach(() => {
  key = 'phc_test'
  send.mockImplementation(async () => new Response('{}'))
  vi.stubGlobal('fetch', send)
  vi.stubGlobal('Netlify', { env: { get: () => key } })
})

const read = async (
  path: string,
  headers: Record<string, string> = {},
  host = 'curate.kleros.io',
) => {
  const work: Promise<unknown>[] = []
  const answer = agentLog(
    new Request(`https://${host}${path}`, {
      headers: {
        'netlify-agent-category': 'other',
        'user-agent': CLAUDE_CODE,
        'cf-connecting-ip': '203.0.113.77',
        cookie: 'session=secret',
        ...headers,
      },
    }),
    { waitUntil: (promise) => void work.push(promise) },
  )
  // The page or file is served as it is, without waiting for the count.
  expect(answer).toBeUndefined()
  await Promise.all(work)
  return send.mock.calls.map(([url, init]) => ({
    url,
    ...JSON.parse(String(init?.body)),
  }))
}

describe('the agent log', () => {
  it('names the agent and the file, and nothing about who sent it', async () => {
    const events = await read('/skills/kleros-curate/SKILL.md?ref=secret', {
      accept: 'text/markdown, */*',
    })

    expect(events).toEqual([
      {
        url: 'https://eu.i.posthog.com/i/v0/e/',
        api_key: 'phc_test',
        event: '$http_log',
        distinct_id: `http_log_${CLAUDE_CODE}`,
        properties: {
          app: 'curate',
          actor: 'agent',
          $raw_user_agent: CLAUDE_CODE,
          $host: 'curate.kleros.io',
          $pathname: '/skills/kleros-curate/SKILL.md',
          $current_url:
            'https://curate.kleros.io/skills/kleros-curate/SKILL.md',
          method: 'GET',
          accept: 'text/markdown, */*',
          agent_category: 'other',
          signature_agent_present: false,
          $process_person_profile: false,
          $ip: '0.0.0.0',
          $geoip_disable: true,
        },
      },
    ])
  })

  it('counts a page by its route, a list by its contract', async () => {
    const list = '0xba0304273a54dfec1fc7f4bccbf4b15519aecf15'
    await read(`/address/${PERSON}`)
    const [person, entry] = await read(`/tcr/100/${list}/0x${'ab'.repeat(32)}`)

    expect(person.properties).toMatchObject({ $pathname: '/address/:address' })
    expect(JSON.stringify(person)).not.toContain(PERSON)
    expect(entry.properties).toMatchObject({
      $pathname: '/tcr/:chainId/:tcrAddress/:itemID',
      chain: 100,
      registry: list,
    })
  })

  it.each([
    ['without a key', () => (key = undefined), '/llms.txt', undefined],
    ['with a blank key', () => (key = ' '), '/llms.txt', undefined],
    ['on a deploy preview', () => {}, '/llms.txt', 'preview--c.netlify.app'],
    ['for a path that is no page', () => {}, '/wp-login.php', undefined],
    ['for a picture', () => {}, '/og-image.png', undefined],
  ])('sends nothing %s', async (_, arrange, path, host) => {
    arrange()
    expect(await read(path, {}, host)).toEqual([])
  })

  // Netlify calls a browser it does not know "other". Whoever is using it
  // has the opt-out of the browser's own analytics, and not of this.
  it('leaves a rare browser’s page loads alone', async () => {
    const page = {
      'user-agent': 'RareBrowser/1.0',
      'sec-fetch-mode': 'navigate',
    }
    expect(await read('/browse', page)).toEqual([])
    expect(
      await read('/browse', { ...page, 'netlify-agent-category': 'none' }),
    ).toEqual([])
  })

  it('counts an agent that says so, even in a browser', async () => {
    const page = { 'sec-fetch-mode': 'navigate' }
    await read('/', { ...page, 'netlify-agent-category': 'ai-agent;user' })
    const events = await read('/', {
      ...page,
      'netlify-agent-category': 'browser',
      'user-agent': CHROME,
      'signature-agent': '"https://chatgpt.com"',
    })

    expect(
      events.map(({ properties }) => properties.signature_agent_present),
    ).toEqual([false, true])
  })

  it('takes no more of a header than a real one holds', async () => {
    const [event] = await read('/llms.txt', {
      'user-agent': `Bot/${'9'.repeat(5000)}`,
      accept: 'a'.repeat(5000),
    })

    expect(event.distinct_id).toHaveLength(200)
    expect(event.properties.$raw_user_agent).toHaveLength(300)
    expect(event.properties.accept).toHaveLength(300)
  })

  it('counts a reader that gives no name', async () => {
    const request = new Request('https://curate.kleros.io/llms.txt', {
      headers: { 'netlify-agent-category': 'none' },
    })
    agentLog(request, { waitUntil: () => {} })
    expect(JSON.parse(String(send.mock.calls[0][1]?.body))).toMatchObject({
      distinct_id: 'http_log_',
      properties: { $raw_user_agent: '' },
    })
  })

  it('fails without a word when the service cannot be reached', async () => {
    send.mockImplementation(() => Promise.reject(new Error('offline')))
    await expect(read('/llms.txt')).resolves.toHaveLength(1)
  })
})

describe('the gate', () => {
  const gate = new RegExp(config.header['netlify-agent-category'])
  const signedGate = new RegExp(signedConfig.header['netlify-agent-category'])

  // https://docs.netlify.com/build/user-agent-categories
  it.each([
    ['ai-agent;user', true],
    ['ai-agent;search', true],
    ['crawler;ai', true],
    ['tooling;custom-code', true],
    ['tooling;general', true],
    ['tooling', true],
    ['other', true],
    ['none', true],
    ['browser', false],
    ['page-preview;general', false],
    ['crawler;general', false],
    ['crawler;social', false],
    ['crawler;seo', false],
    ['tooling;monitoring', false],
    ['tooling;netlify-service', false],
    ['tooling;prerender', false],
  ])('for %s is %s', (category, open) => {
    expect(gate.test(category)).toBe(open)
  })

  it('lets a browser through only with a signature, and only once', () => {
    expect(signedLog).toBe(agentLog)
    expect(signedConfig).toEqual({
      ...config,
      header: { 'netlify-agent-category': '^browser', 'signature-agent': true },
    })
    expect(signedGate.test('browser')).toBe(true)
    expect(signedGate.test('ai-agent;user')).toBe(false)
  })

  it('never stands in the way of the page', () => {
    expect(config).toMatchObject({
      path: '/*',
      excludedPath: '/assets/*',
      method: 'GET',
      onError: 'bypass',
    })
  })
})
