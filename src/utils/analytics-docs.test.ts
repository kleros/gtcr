import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import packageJson from '../../package.json'
import { EVENT_NAMES } from './analytics'

/*
 * What docs/analytics.md promises its readers (the people who build the
 * dashboards, and counsel) stays true of the code.
 */

const docs = readFileSync('docs/analytics.md', 'utf8')

describe('docs/analytics.md', () => {
  it('lists the app’s events, each once and no other', () => {
    const listed = [...docs.matchAll(/^\| `([a-z_]+)` +\|/gm)].map(
      ([, name]) => name,
    )

    expect(listed).toEqual([...EVENT_NAMES])
  })

  it('is right that PostHog’s client is pinned to an exact version', () => {
    const { dependencies, resolutions } = packageJson
    const posthog = Object.entries({ ...dependencies, ...resolutions }).filter(
      ([name]) => /posthog/.test(name),
    )

    expect(posthog.map(([name]) => name)).toContain('posthog-js')
    for (const [name, version] of posthog)
      expect(version, name).toMatch(/^\d+\.\d+\.\d+$/)
  })
})
