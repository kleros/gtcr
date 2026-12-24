import { describe, expect, it } from 'vitest'
import {
  loadInBackground,
  loadOptional,
  onlyBackgroundLoadsPending,
  wasOptional,
} from './background-preload'

describe('loadInBackground', () => {
  it('counts a load while it runs, and gives its result', async () => {
    let finish: (module: string) => void = () => {}
    const loading = loadInBackground(
      () =>
        new Promise<string>((resolve) => {
          finish = resolve
        }),
    )
    expect(onlyBackgroundLoadsPending()).toBe(true)
    finish('module')
    await expect(loading).resolves.toBe('module')
    expect(onlyBackgroundLoadsPending()).toBe(false)
  })

  it('passes a failure on to its caller, then stops counting it', async () => {
    const failing = loadInBackground(() => Promise.reject(new Error('gone')))
    expect(onlyBackgroundLoadsPending()).toBe(true)
    await expect(failing).rejects.toThrow('gone')
    expect(onlyBackgroundLoadsPending()).toBe(false)
  })
})

/*
 * What the browsers say when a file does not load, and Vite for its styles.
 */
const failed = {
  chrome: (file: string) =>
    new TypeError(
      `Failed to fetch dynamically imported module: https://curate.kleros.io/assets/${file}`,
    ),
  firefox: (file: string) =>
    new TypeError(
      `error loading dynamically imported module: https://curate.kleros.io/assets/${file}`,
    ),
  safari: () => new TypeError('Importing a module script failed.'),
  styles: (file: string) =>
    new Error(`Unable to preload CSS for /assets/${file}`),
}

describe('loadOptional', () => {
  /** Whether this failure, while event-sink loads, is taken for its own. */
  const during = async (error: Error) => {
    let taken: boolean | undefined
    const loading = loadOptional('event-sink', async () => {
      taken = wasOptional(error)
      throw error
    })
    await expect(loading).rejects.toBe(error)
    return taken
  }

  it('is known by its file’s name when it fails', async () => {
    const file = 'event-sink-c3jZZAYY.js'
    expect(await during(failed.chrome(file))).toBe(true)
    expect(await during(failed.firefox(file))).toBe(true)
  })

  // The tab must still reload for that page's new code.
  it('does not cover a page that fails at the same moment', async () => {
    expect(await during(failed.chrome('index-B1x_9.js'))).toBe(false)
    expect(await during(failed.firefox('index-B1x_9.js'))).toBe(false)
    expect(await during(failed.styles('index-B1x_9.css'))).toBe(false)
  })

  it('is taken to be what failed where the browser names no file', async () => {
    expect(await during(failed.safari())).toBe(true)
  })

  it('covers nothing once it is in, or has failed', async () => {
    await loadOptional('event-sink', () => Promise.resolve())
    await during(failed.safari())
    expect(wasOptional(failed.chrome('event-sink-c3jZZAYY.js'))).toBe(false)
    expect(wasOptional(failed.safari())).toBe(false)
  })
})
