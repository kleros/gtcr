import {
  posthog,
  type CaptureResult,
  type PostHogConfig,
} from 'posthog-js/dist/module.slim.no-external'
import type { AnalyticsEvent } from './analytics'
import { APP, RELAY_PATH, placeOf, referrerHost } from './analytics-privacy'

/*
 * The one file that knows the analytics service, PostHog (EU cloud): to
 * change service, write another openSink. It is loaded on its own, late, and
 * only where analytics runs (analytics.ts).
 *
 * Two things hold it to what the privacy notice says. The library is the
 * slim build that never downloads code: session replay, surveys, heatmaps,
 * experiments and PostHog's own click tracking are not in it, so nobody can
 * switch them on. And because it adds dozens of properties to every event,
 * and more with each release, nothing leaves by default: minimise() rebuilds
 * each event from the short list below. package.json pins the exact version;
 * docs/analytics.md says how to move to another.
 */

/** The names of PostHog's own that are wanted; its other events are dropped. */
const POSTHOG_EVENTS = new Set(['$pageview', '$pageleave', '$autocapture'])

const KEPT = [
  // Without these the event is refused, or not counted as cookieless.
  'token',
  'distinct_id',
  '$cookieless_mode',
  '$host',
  '$lib',
  '$lib_version',
  // The kind of device.
  '$browser',
  '$os',
  '$device_type',
  // How long the page being left was read, and how far down.
  '$prev_pageview_duration',
  '$prev_pageview_last_scroll_percentage',
  '$prev_pageview_max_scroll_percentage',
  '$prev_pageview_last_content_percentage',
  '$prev_pageview_max_content_percentage',
  // A click (asAutocapture).
  '$event_type',
  '$el_text',
  '$external_click_url',
  '$elements',
  // The app's own (EventProps in analytics.ts).
  'kind',
  'registry',
  'action',
  'reconnected',
]

/**
 * An event cut down to what is meant to be sent, or null for none. `left` is
 * the page in view before it, for an event that says how that one was read.
 */
export const minimise = (
  event: CaptureResult,
  left?: string,
): CaptureResult | null => {
  if (event.event.startsWith('$') && !POSTHOG_EVENTS.has(event.event))
    return null
  const all = event.properties
  // An event of the app's says where it happened: one held while this file
  // loaded may be from the page before. PostHog's own ($pageleave) is here.
  const { page, chain } = all.page
    ? { page: String(all.page), chain: all.chain }
    : placeOf(window.location.pathname)
  // PostHog forgets the browser's name before it could tell an agent's.
  const actor = all.$browser_type === 'bot' ? 'agent' : 'human'
  const version = Math.trunc(all.$browser_version) || undefined
  return {
    uuid: event.uuid,
    event: event.event,
    timestamp: event.timestamp,
    properties: {
      ...Object.fromEntries(
        KEPT.filter((name) => name in all).map((name) => [name, all[name]]),
      ),
      app: APP,
      actor,
      chain,
      $pathname: page,
      $current_url: `${window.location.origin}${page}`,
      ...(left &&
        '$prev_pageview_duration' in all && { $prev_pageview_pathname: left }),
      $referring_domain: referrerHost(document.referrer) ?? '$direct',
      $browser_version: version,
      // PostHog mixes it into the visitor's id for the day, then deletes it.
      // Made of the facts above, because a phone's own can name its model.
      // The app's name is first because PostHog tells sites apart only by
      // kleros.io: without it the id would be the same on Court and here.
      $raw_user_agent: [
        APP,
        actor,
        all.$browser,
        version,
        all.$os,
        all.$device_type,
      ].join(' '),
      // No profile of anyone is made, and no place is worked out from the
      // address the event came from.
      $process_person_profile: false,
      $geoip_disable: true,
    },
  }
}

/** A click as PostHog's own click tracking words it, for its reports. */
const asAutocapture = (click: NonNullable<AnalyticsEvent['click']>) => {
  if ('label' in click)
    return {
      $event_type: 'click',
      $el_text: click.label,
      $elements: [{ tag_name: 'button', $el_text: click.label }],
    }
  const { destination } = click
  return {
    $event_type: 'click',
    $elements: [{ tag_name: 'a', attr__href: destination }],
    ...(destination.startsWith('http') && { $external_click_url: destination }),
  }
}

/** The app's two events that PostHog has a name for. */
const POSTHOG_NAMES: Partial<Record<AnalyticsEvent['name'], string>> = {
  page: '$pageview',
  click: '$autocapture',
}

/**
 * Starts the service and returns the way to send it an event. `refused` is
 * asked before anything leaves, the event sent as the tab closes included.
 */
export const openSink = (key: string, refused: () => boolean) => {
  let inView: string | undefined

  const config: Partial<PostHogConfig> = {
    api_host: RELAY_PATH,
    ui_host: 'https://eu.posthog.com',

    // Nothing is kept in the browser, and nobody is recognised tomorrow. (As
    // it starts, PostHog's client tries localStorage with an entry it removes
    // at once; docs/analytics-cnil-record.md says so.)
    cookieless_mode: 'always',
    persistence: 'memory',
    person_profiles: 'never',

    // The app reports its own page views and clicks. PostHog's client adds
    // how long each page was read and how far down, and says when it closes.
    capture_pageview: false,
    capture_pageleave: true,
    autocapture: false,

    // No code and no settings from PostHog while the app runs.
    disable_external_dependency_loading: true,
    advanced_disable_flags: true,

    // No campaign tags, and the referrer's host only (minimise).
    save_campaign_params: false,
    save_referrer: false,
    // The phone's model, which the browser would have to be asked for.
    disableDeviceModel: true,

    // Agents that run a browser are counted, as agents (minimise).
    opt_out_useragent_filter: true,
    // Otherwise a link with ?__posthog_debug=true turns it on.
    debug: false,

    before_send: (event) => {
      const kept = event && !refused() ? minimise(event, inView) : null
      if (kept?.event === '$pageview') inView = kept.properties.$pathname
      return kept
    },
  }
  posthog.init(key, config)

  return ({ name, at, click, ...props }: AnalyticsEvent): void => {
    posthog.capture(
      POSTHOG_NAMES[name] ?? name,
      { ...props, ...(click && asAutocapture(click)) },
      {
        // An event held while this file loaded keeps the time it happened.
        timestamp: new Date(at),
        // Not a moment later: the click may be taking this page away.
        send_instantly: true,
      },
    )
  }
}
