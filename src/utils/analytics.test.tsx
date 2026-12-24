/**
 * @vitest-environment jsdom
 * @vitest-environment-options { "url": "https://curate.kleros.io/browse" }
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dropPageListeners } from 'test/page-listeners'
import type { AnalyticsEvent } from './analytics'

/*
 * The wrapper every page counts through: when it runs, when it must not, and
 * that turning it off holds. The service itself is replaced here; what it
 * sends is in event-sink.test.tsx.
 */

const LIST = '0xBA0304273A54DFEC1FC7F4BCCBF4B15519AECF15'

const mocks = vi.hoisted(() => ({
  openSink: vi.fn(),
  sent: vi.fn(),
}))
vi.mock('./event-sink', () => ({ openSink: mocks.openSink }))

/** Runs what waits for an idle browser. */
let goIdle: () => void
const signals = navigator as unknown as Record<string, unknown>

dropPageListeners()

beforeEach(() => {
  vi.resetModules()
  vi.stubEnv('REACT_APP_POSTHOG_KEY', 'phc_test')
  mocks.openSink.mockImplementation(() => mocks.sent)
  const idle: (() => void)[] = []
  vi.stubGlobal('requestIdleCallback', (run: () => void) => idle.push(run))
  goIdle = () => idle.splice(0).forEach((run) => run())
  window.history.replaceState(null, '', '/browse')
})

afterEach(() => {
  delete signals.doNotTrack
  delete signals.globalPrivacyControl
  document.body.innerHTML = ''
})

/** The wrapper as a page that has just loaded has it. */
const fresh = () => import('./analytics')
const running = async () => {
  const analytics = await fresh()
  analytics.startAnalytics()
  goIdle()
  await vi.waitFor(() => expect(mocks.openSink).toHaveBeenCalled())
  return analytics
}
/** Long enough for a load that must not happen to have happened. */
const settled = async () => {
  goIdle()
  await new Promise((resolve) => setTimeout(resolve, 20))
}
const events = (): AnalyticsEvent[] =>
  mocks.sent.mock.calls.map(([event]) => event)

const setSignal = (name: string, value: unknown) =>
  Object.defineProperty(navigator, name, { value, configurable: true })

describe('analytics', () => {
  it('says what happened, where and when', async () => {
    const { track, trackPage } = await running()
    window.history.pushState(null, '', `/tcr/100/${LIST}/submit?a=secret`)
    trackPage()
    track('submit_started', { kind: 'stake', registry: LIST })

    const place = {
      page: '/tcr/:chainId/:tcrAddress/submit',
      chain: 100,
      at: expect.any(Number),
    }
    expect(events()).toEqual([
      { name: 'page', ...place, registry: undefined },
      {
        name: 'submit_started',
        ...place,
        kind: 'stake',
        registry: LIST.toLowerCase(),
      },
    ])
  })

  // A governor's wallet can act on another chain than the page's.
  it('takes the chain it is told over the page’s', async () => {
    const { track } = await running()
    window.history.pushState(null, '', '/launch/1')
    track('launch_started', { chain: 100 })
    track('launch_started', { chain: undefined })

    expect(events().map(({ chain }) => chain)).toEqual([100, 1])
  })

  it('counts clicks, except on what is private', async () => {
    await running()
    document.body.innerHTML = `
      <button id="a">Connect</button>
      <span class="ph-no-capture"><button id="b">0xd8dA…6045</button></span>
      <p id="c">Text</p>`
    for (const id of ['a', 'b', 'c'])
      document.querySelector<HTMLElement>(`#${id}`)?.click()

    expect(events()).toEqual([
      expect.objectContaining({ name: 'click', click: { label: 'Connect' } }),
    ])
  })

  it('counts a click its button keeps to itself', async () => {
    await running()
    document.body.innerHTML = '<div><button>Copy</button></div>'
    const button = document.querySelector('button')!
    button.addEventListener('click', (event) => event.stopPropagation())
    button.click()

    expect(events()).toHaveLength(1)
  })

  it('waits for the page, then sends what happened meanwhile', async () => {
    const { startAnalytics, track } = await fresh()
    startAnalytics()
    track('list_viewed')
    window.history.pushState(null, '', '/guide')
    track('guide_opened')
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(mocks.openSink).not.toHaveBeenCalled()

    goIdle()
    await vi.waitFor(() => expect(events()).toHaveLength(2))
    // Each with the page it happened on, not the page in view by then.
    expect(events().map(({ name, page }) => [name, page])).toEqual([
      ['list_viewed', '/browse'],
      ['guide_opened', '/guide'],
    ])
  })

  it('does not count a page the browser loads ahead, until it is seen', async () => {
    const page = document as unknown as Record<string, unknown>
    Object.defineProperty(page, 'prerendering', {
      value: true,
      configurable: true,
    })
    const { startAnalytics, trackPage } = await fresh()
    startAnalytics()
    trackPage()
    await settled()
    expect(mocks.openSink).not.toHaveBeenCalled()

    delete page.prerendering
    document.dispatchEvent(new Event('prerenderingchange'))
    goIdle()
    await vi.waitFor(() => expect(events()).toHaveLength(1))
  })

  it('holds a page’s worth of events, not a runaway’s', async () => {
    const { startAnalytics, track } = await fresh()
    startAnalytics()
    for (let i = 0; i < 500; i++) track('list_viewed')
    goIdle()

    await vi.waitFor(() => expect(events()).toHaveLength(50))
  })

  it('starts once', async () => {
    const { startAnalytics } = await running()
    startAnalytics()
    await settled()
    document.body.innerHTML = '<button>Connect</button>'
    document.querySelector('button')!.click()

    expect(mocks.openSink).toHaveBeenCalledTimes(1)
    expect(events()).toHaveLength(1)
  })

  it('never gets in the way of what it counts', async () => {
    const { track } = await running()
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    mocks.sent.mockImplementation(() => {
      throw new Error('broken')
    })

    expect(() => track('transaction_initiated')).not.toThrow()
  })

  it('counts nothing for a visit whose load was blocked', async () => {
    mocks.openSink.mockImplementation(() => {
      throw new Error('blocked')
    })
    const { track } = await running()
    await settled()
    expect(() => track('list_viewed')).not.toThrow()
    await settled()

    expect(mocks.openSink).toHaveBeenCalledTimes(1)
    expect(mocks.sent).not.toHaveBeenCalled()
  })
})

describe('where it runs', () => {
  const doesNothing = async () => {
    const analytics = await fresh()
    analytics.startAnalytics()
    analytics.track('list_viewed')
    analytics.trackPage()
    await settled()
    expect(mocks.openSink).not.toHaveBeenCalled()
    return analytics
  }

  it.each(['', '  '])('needs a key ("%s" is none)', async (key) => {
    vi.stubEnv('REACT_APP_POSTHOG_KEY', key)
    const { analyticsRunsHere } = await doesNothing()

    expect(analyticsRunsHere()).toBe(false)
    expect(document.addEventListener).not.toHaveBeenCalled()
  })

  it.each([
    ['curate.kleros.io', true],
    ['curate.kleros.builders', true],
    ['localhost', false],
    ['deploy-preview-7--kleros-curate.netlify.app', false],
    ['curate.kleros.io.evil.test', false],
  ])('on %s is %s', async (hostname, runs) => {
    vi.stubGlobal('location', { ...window.location, hostname, pathname: '/' })
    const { analyticsRunsHere } = await fresh()

    expect(analyticsRunsHere()).toBe(runs)
  })

  it.each([
    ['doNotTrack', '1'],
    ['globalPrivacyControl', true],
  ])('not in a browser that says no (%s)', async (name, value) => {
    setSignal(name, value)
    const { analyticsRefusal } = await doesNothing()

    expect(analyticsRefusal()).toBe('signal')
  })

  it.each([
    ['doNotTrack', '0'],
    ['doNotTrack', null],
    ['globalPrivacyControl', false],
  ])('in a browser that says %s is %s', async (name, value) => {
    setSignal(name, value)
    const { analyticsRefusal } = await running()

    expect(analyticsRefusal()).toBeUndefined()
  })

  it('not where a refusal could not be remembered', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError')
    })
    const { analyticsRefusal, setAnalyticsOff } = await doesNothing()

    expect(analyticsRefusal()).toBe('storage')
    expect(() => setAnalyticsOff(true)).not.toThrow()
  })
})

describe('turning it off', () => {
  it('holds at once, and on the next visit', async () => {
    const { analyticsRefusal, setAnalyticsOff, track } = await running()
    setAnalyticsOff(true)
    track('list_viewed')
    expect(events()).toEqual([])
    expect(analyticsRefusal()).toBe('choice')
    // The service asks too, before the event it sends as the tab closes.
    expect(mocks.openSink.mock.calls[0][1]()).toBe(true)

    vi.resetModules()
    mocks.openSink.mockClear()
    const next = await fresh()
    next.startAnalytics()
    next.track('list_viewed')
    await settled()
    expect(mocks.openSink).not.toHaveBeenCalled()
  })

  it('holds in a tab that was already open', async () => {
    const { track } = await running()
    localStorage.setItem('curate-analytics-off', '1') // Set by another tab.
    track('list_viewed')

    expect(events()).toEqual([])
  })

  // Storage that is full, or read-only as in some private windows.
  it('holds for the visit in a browser that will not keep it', async () => {
    const { analyticsRefusal, setAnalyticsOff, track } = await running()
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError')
    })
    setAnalyticsOff(true)
    track('list_viewed')
    expect(events()).toEqual([])
    expect(analyticsRefusal()).toBe('storage')

    setAnalyticsOff(false)
    expect(analyticsRefusal()).toBeUndefined()
  })

  it('drops what was waiting to be sent', async () => {
    const { startAnalytics, setAnalyticsOff, track } = await fresh()
    startAnalytics()
    track('list_viewed')
    setAnalyticsOff(true)
    setAnalyticsOff(false)
    goIdle()
    await vi.waitFor(() => expect(mocks.openSink).toHaveBeenCalled())

    expect(events()).toEqual([])
  })

  it('can be undone without a reload', async () => {
    localStorage.setItem('curate-analytics-off', '1')
    const { startAnalytics, setAnalyticsOff, track } = await fresh()
    startAnalytics()
    await settled()
    expect(mocks.openSink).not.toHaveBeenCalled()

    setAnalyticsOff(false)
    track('list_viewed')
    await vi.waitFor(() => expect(events()).toHaveLength(1))
  })
})
