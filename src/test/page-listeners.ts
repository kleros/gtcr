import { afterEach, beforeEach, vi } from 'vitest'

/**
 * For a test file that loads a module afresh in each test: takes away what
 * the last copy attached to the page, which would otherwise still answer.
 */
export const dropPageListeners = () => {
  let targets: EventTarget[] = []

  beforeEach(() => {
    targets = [window, document]
    targets.forEach((target) => vi.spyOn(target, 'addEventListener'))
  })

  afterEach(() => {
    targets.forEach((target) =>
      vi
        .mocked(target.addEventListener)
        .mock.calls.forEach((listener) =>
          target.removeEventListener(...listener),
        ),
    )
  })
}
