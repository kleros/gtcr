import { clickOf, type Click } from './analytics-click'
import { ANALYTICS_HOSTS, placeOf, type Place } from './analytics-privacy'
import { loadOptional } from './background-preload'

/*
 * Curate's analytics, whatever the service behind it: the app calls track()
 * and only event-sink.ts knows PostHog. Without a key (REACT_APP_POSTHOG_KEY)
 * and off the two live domains nothing runs, not even the download. It never
 * takes a wallet address, a transaction hash or typed text; what each event
 * means is in docs/analytics.md.
 */

export type ListKind = 'standard' | 'stake'

/** What a transaction is for. */
export type TransactionAction =
  | 'submit'
  | 'challenge'
  | 'remove'
  | 'evidence'
  | 'appeal'
  | 'withdraw'
  | 'execute'
  | 'rewards'
  | 'approve'
  | 'deploy'
  | 'govern'

/** Every event the app names. docs/analytics.md says when each is sent. */
export const EVENT_NAMES = [
  'list_viewed',
  'entry_viewed',
  'submit_started',
  'submit_ready',
  'wallet_connected',
  'atlas_signed_in',
  'upload_done',
  'transaction_initiated',
  'transaction_confirmed',
  'dispute_created',
  'launch_started',
  'guide_opened',
] as const

export type EventName = (typeof EVENT_NAMES)[number]

export interface EventProps {
  /** Left out where the page's URL names it. */
  chain?: number
  kind?: ListKind
  /** The list's contract: public, and never a person's address. */
  registry?: string
  action?: TransactionAction
  /** The wallet came back by itself when the page loaded. */
  reconnected?: boolean
}

/** What a transaction does, for the events that follow it. */
export type TransactionPurpose = Pick<EventProps, 'kind' | 'registry'> & {
  action: TransactionAction
}

/** An event on its way to the service, with where and when it happened. */
export interface AnalyticsEvent extends EventProps {
  name: EventName | 'page' | 'click'
  page: Place['page']
  at: number
  click?: Click
}

/** Kept by the browser when a person turns analytics off (/privacy). */
const OFF_KEY = 'curate-analytics-off'

/** They said no, but the browser would not keep it: no for this visit. */
let saidNo = false

/**
 * Why nothing may be sent from this browser: the person turned it off, the
 * browser asks not to be tracked (Do Not Track, Global Privacy Control), or
 * it keeps nothing for this site, so it could not remember being told no.
 */
export type Refusal = 'choice' | 'signal' | 'storage'

export const analyticsRefusal = (): Refusal | undefined => {
  const { doNotTrack, globalPrivacyControl } = navigator as Navigator & {
    globalPrivacyControl?: boolean
  }
  if (globalPrivacyControl || doNotTrack === '1') return 'signal'
  if (saidNo) return 'storage'
  try {
    return localStorage.getItem(OFF_KEY) ? 'choice' : undefined
  } catch {
    return 'storage'
  }
}

const analyticsKey = (): string =>
  import.meta.env.REACT_APP_POSTHOG_KEY?.trim() ?? ''

/** Whether this site measures its audience at all. */
export const analyticsRunsHere = (): boolean =>
  !!analyticsKey() && ANALYTICS_HOSTS.includes(window.location.hostname)

/** Events held until the service's code is in. Past this, a page is stuck. */
const MAX_WAITING = 50

let waiting: AnalyticsEvent[] | undefined
let send: ((event: AnalyticsEvent) => void) | undefined
let loading = false

/** Never throws: a transaction must not fail because it was counted. */
const report = (event: Pick<AnalyticsEvent, 'name' | 'click'> & EventProps) => {
  if (!waiting || analyticsRefusal()) return
  const { page, chain } = placeOf(window.location.pathname)
  const full: AnalyticsEvent = {
    ...event,
    chain: event.chain ?? chain,
    registry: event.registry?.toLowerCase(),
    page,
    at: Date.now(),
  }
  try {
    if (send) send(full)
    else if (waiting.length < MAX_WAITING) waiting.push(full)
  } catch (err) {
    console.warn('Could not count', event.name, err)
  }
}

/** Counts something a person did. Does nothing while analytics is off. */
export const track = (name: EventName, props: EventProps = {}): void =>
  report({ ...props, name })

/** Counts the page in view: on arrival, then on each change of path. */
export const trackPage = (): void => report({ name: 'page' })

const trackClick = ({ target }: MouseEvent) => {
  const click = clickOf(target)
  if (click) report({ name: 'click', click })
}

const load = async () => {
  if (!waiting || send || loading || analyticsRefusal()) return
  loading = true
  try {
    const { openSink } = await loadOptional(
      'event-sink',
      () => import('./event-sink'),
    )
    send = openSink(analyticsKey(), () => !!analyticsRefusal())
    waiting.forEach(send)
    waiting = []
  } catch {
    // Blocked, or the network dropped: this visit is not counted.
    waiting = undefined
  }
  loading = false
}

/** Runs once the page is seen, has loaded, and the browser is idle. */
const whenIdle = (run: () => void) => {
  // Chrome may load a page it expects to be opened next, and never show it.
  if ((document as { prerendering?: boolean }).prerendering) {
    document.addEventListener('prerenderingchange', () => whenIdle(run), {
      once: true,
    })
    return
  }
  const idle = () => {
    if ('requestIdleCallback' in window)
      window.requestIdleCallback(run, { timeout: 5000 })
    // Safari has no idle callback.
    else setTimeout(run, 1500)
  }
  if (document.readyState === 'complete') idle()
  else window.addEventListener('load', idle, { once: true })
}

/**
 * Called once, before the app renders, so nothing it reports is missed. The
 * service's code (about 60 kB) comes after everything the page needs.
 */
export const startAnalytics = (): void => {
  if (!analyticsRunsHere()) return
  waiting = []
  // On the way down: some buttons keep their click from the rows they are in.
  document.addEventListener('click', trackClick, { capture: true })
  whenIdle(() => void load())
}

/**
 * Turns analytics off for this browser, or back on. Off applies at once, in
 * every open tab: the choice is read again before each event.
 */
export const setAnalyticsOff = (off: boolean): void => {
  saidNo = false
  try {
    if (off) localStorage.setItem(OFF_KEY, '1')
    else localStorage.removeItem(OFF_KEY)
  } catch {
    saidNo = off
  }
  if (!off) void load()
  else if (waiting) waiting = []
}
