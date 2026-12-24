import { css, keyframes } from 'styled-components'

const rise = keyframes`
  from { opacity: 0; transform: translateY(6px); }
  to { opacity: 1; transform: none; }
`

/**
 * Staggered entrance: give each element `style={{ '--i': n }}`. Short, so the
 * last of a page is readable half a second after its data. Not for what takes
 * a skeleton's place (a list, an entry): that is there at once.
 */
export const reveal = css`
  animation: ${rise} 320ms cubic-bezier(0.16, 1, 0.3, 1) both;
  animation-delay: calc(var(--i, 0) * 25ms);

  @media (prefers-reduced-motion: reduce) {
    animation: none;
  }
`
