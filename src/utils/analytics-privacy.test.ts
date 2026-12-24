import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { AGENT_FILES } from 'pages/guide/content'
import {
  UNKNOWN_PAGE,
  cleanLabel,
  destinationOf,
  majorVersions,
  placeOf,
  referrerHost,
} from './analytics-privacy'

/*
 * What analytics may know is decided here, for the browser and for the edge
 * functions: these are the rules the privacy notice and the CNIL record rest
 * on, so each one has a test.
 */

const LIST = '0xba0304273a54dfec1fc7f4bccbf4b15519aecf15'
const ITEM = `0x${'ab'.repeat(32)}`
const PERSON = '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045'

describe('placeOf', () => {
  it.each([
    ['/', { page: '/' }],
    ['/browse', { page: '/browse' }],
    ['/browse/', { page: '/browse' }],
    ['/guide', { page: '/guide' }],
    ['/privacy', { page: '/privacy' }],
    ['/landing/', { page: '/landing' }],
    ['/launch/100', { page: '/launch/:chainId', chain: 100 }],
    ['/factory/1', { page: '/factory/:chainId', chain: 1 }],
    [
      '/factory-permanent/11155111',
      { page: '/factory-permanent/:chainId', chain: 11155111 },
    ],
    [
      `/tcr/100/${LIST}`,
      { page: '/tcr/:chainId/:tcrAddress', chain: 100, registry: LIST },
    ],
    [
      `/tcr/100/${LIST}/submit`,
      { page: '/tcr/:chainId/:tcrAddress/submit', chain: 100, registry: LIST },
    ],
    [
      `/tcr/100/${LIST}/${ITEM}`,
      {
        page: '/tcr/:chainId/:tcrAddress/:itemID',
        chain: 100,
        registry: LIST,
      },
    ],
  ])('names %s by its route', (path, place) => {
    expect(placeOf(path)).toEqual(place)
  })

  it('never holds a person’s address or an entry’s id', () => {
    for (const path of [
      `/address/${PERSON}`,
      `/address/${PERSON.toLowerCase()}/`,
      `/address/vitalik.eth`,
      `/tcr/100/${LIST}/${ITEM}`,
      `/tcr/${LIST}/${ITEM}`,
      `/anything/${PERSON}`,
      `/skills/${PERSON}`,
    ]) {
      const told = JSON.stringify(placeOf(path)).toLowerCase()
      expect(told).not.toContain(PERSON.toLowerCase())
      expect(told).not.toContain(ITEM)
      expect(told).not.toContain('vitalik')
    }
    expect(placeOf(`/address/${PERSON}`)).toEqual({ page: '/address/:address' })
  })

  it('writes a list’s contract one way, however the link did', () => {
    const { registry } = placeOf(
      `/tcr/1/${LIST.toUpperCase().replace('X', 'x')}`,
    )
    expect(registry).toBe(LIST)
  })

  it.each(['/wp-login.php', '/tcr', '/tcr/100', '/tcr/100/0x12', '/pro', ''])(
    'keeps nothing of a path it does not know (%s)',
    (path) => {
      expect(placeOf(path)).toEqual({ page: UNKNOWN_PAGE })
    },
  )

  // A page missing here would be counted as unknown for ever.
  it('knows every route of the app', () => {
    const router = readFileSync('src/bootstrap/app-router.tsx', 'utf8')
    const paths = [...router.matchAll(/\bpath="(\/[^"]*)"/g)].map(
      ([, path]) => path,
    )
    expect(paths.length).toBeGreaterThan(9)
    for (const path of paths) {
      const visited = path
        .replace(':chainId', '100')
        .replace(':tcrAddress', LIST)
        .replace(':itemID', ITEM)
        .replace(':address', PERSON)
      expect(placeOf(visited).page).toBe(path)
    }
  })

  it('knows every file written for agents, and its short names', () => {
    const filesIn = (folder: string): string[] =>
      readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
        const path = `${folder}/${entry.name}`
        return entry.isDirectory() ? filesIn(path) : path
      })
    const skills = filesIn('public/skills').map((path) =>
      path.replace(/^public/, ''),
    )
    const aliases = readFileSync('public/_redirects', 'utf8')
      .split('\n')
      .map((line) => line.split(/\s+/)[0])
      .filter((path) => /^\/(agent|skills)[^*]*$/.test(path))
    const files = [
      // The rest are kept elsewhere (kleros/kleros-skills).
      ...AGENT_FILES.map(({ href }) => href).filter((href) =>
        href.startsWith('/'),
      ),
      ...skills,
      ...aliases,
      '/.well-known/llms.txt',
      '/skills/kleros-curate/references/submit-an-item.md',
    ]
    expect(files.length).toBeGreaterThan(8)
    for (const file of files) expect(placeOf(file)).toEqual({ page: file })
  })
})

describe('destinationOf', () => {
  const here = `https://curate.kleros.io/tcr/100/${LIST}?page=2`

  it.each([
    [`/address/${PERSON}`, '/address/:address'],
    [
      `/tcr/100/${LIST}/${ITEM}?attachment=x`,
      '/tcr/:chainId/:tcrAddress/:itemID',
    ],
    ['?page=3', '/tcr/:chainId/:tcrAddress'],
    ['#history', '/tcr/:chainId/:tcrAddress'],
    ['/llms.txt', '/llms.txt'],
    [`https://gnosisscan.io/address/${PERSON}`, 'https://gnosisscan.io'],
    ['https://court.kleros.io/cases/123?ref=me', 'https://court.kleros.io'],
    ['mailto:someone@example.org', 'mailto:'],
    ['blob:https://curate.kleros.io/8a6e', 'blob:'],
    ['https://', UNKNOWN_PAGE],
  ])('takes %s for %s', (href, destination) => {
    expect(destinationOf(href, here)).toBe(destination)
  })
})

describe('referrerHost', () => {
  it('keeps the site and drops the page, the search and the tags', () => {
    expect(
      referrerHost('https://chatgpt.com/c/68a1?utm_source=chatgpt.com#x'),
    ).toBe('chatgpt.com')
  })

  it.each(['', 'not a url', 'about:blank'])('is nothing for "%s"', (value) => {
    expect(referrerHost(value)).toBeUndefined()
  })
})

describe('cleanLabel', () => {
  it.each([
    ['Submit Token', 'Submit Token'],
    ['  Show\n   more ', 'Show more'],
    ['Challenge · 1,234.56 xDAI', 'Challenge · # xDAI'],
    ['Page 12', 'Page #'],
    ['2nd request', '#nd request'],
    ['Copy 0xd8dA…6045', 'Copy *'],
    ['0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045', '*'],
    ['Vote details for juror 0xab12...cd34', 'Vote details for juror *'],
    ['Remove passport.pdf', 'Remove *'],
    ['Send to someone@example.org', 'Send to *'],
    ['Profile of vitalik.eth', 'Profile of *'],
    ['Open QmZ7RVU7re1g8nXDbAFMHV99pyie3dn4cY7Ga2X4h8mDpV', 'Open *'],
    // The app's own words are left alone.
    ['Sign in with Kleros…', 'Sign in with Kleros…'],
    ['What’s next? Read the guide.', 'What’s next? Read the guide.'],
    ['', ''],
  ])('reads "%s" as "%s"', (text, label) => {
    expect(cleanLabel(text)).toBe(label)
  })

  it('is short, whatever it is given', () => {
    expect(cleanLabel('word '.repeat(1000)).length).toBeLessThanOrEqual(60)
  })
})

describe('majorVersions', () => {
  it('leaves the browser and its major version', () => {
    expect(
      majorVersions(
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.7499.41 Safari/537.36',
      ),
    ).toBe(
      'Mozilla/5 (Macintosh; Intel Mac OS X 10) AppleWebKit/537 (KHTML, like Gecko) Chrome/143 Safari/537',
    )
  })
})
