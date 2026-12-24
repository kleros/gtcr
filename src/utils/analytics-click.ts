import { PRIVATE_CLASS, cleanLabel, destinationOf } from './analytics-privacy'

/*
 * Which control a click pressed. The analytics service could collect clicks
 * by itself, but it would send the element, every element around it, their
 * attributes and their text. All that is wanted, and all the audience
 * measurement exemption allows, is a button's label or a link's destination.
 */

export type Click = { label: string } | { destination: string }

/** What counts as a button. A field is never one, so typing is never read. */
const CONTROLS = [
  'a[href]',
  'button',
  ...['button', 'menuitem', 'option', 'radio', 'switch', 'tab'].map(
    (role) => `[role="${role}"]`,
  ),
].join(',')

/** The link or button a click landed on, if it may be reported. */
export const clickOf = (target: EventTarget | null): Click | undefined => {
  if (!(target instanceof Element) || target.closest(`.${PRIVATE_CLASS}`))
    return undefined
  const control = target.closest<HTMLElement>(CONTROLS)
  if (!control) return undefined

  // A link's text is often what it leads to: an entry, a list, an address.
  const href = control.getAttribute('href')
  if (href !== null)
    return { destination: destinationOf(href, window.location.href) }

  const label = cleanLabel(
    control.getAttribute('aria-label') ??
      // eslint-disable-next-line unicorn/prefer-text-content -- the label as it shows: textContent adds hidden words and joins what stands apart
      control.innerText ??
      control.textContent ??
      '',
  )
  return label ? { label } : undefined
}
