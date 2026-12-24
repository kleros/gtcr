import { css } from 'styled-components'

/*
 * One of a row of quiet links that open something (the listing policy, the
 * parameters, how a list works): its icon, then its words. A phone fits the
 * row on one line without the icons, and an underline says what they are.
 */
export const quietLink = css`
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-height: 32px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--color-text);
  font-family: inherit;
  font-size: var(--fs-small);
  line-height: var(--lh-small);
  font-weight: 500;
  text-decoration: none;
  white-space: nowrap;
  cursor: pointer;

  > svg {
    flex: 0 0 auto;
    color: var(--color-muted);
    transition: color var(--motion);
  }

  > span {
    text-decoration: underline;
    text-decoration-color: transparent;
    text-underline-offset: 4px;
    transition: text-decoration-color var(--motion);
  }

  &:hover > svg {
    color: var(--color-text);
  }

  &:hover > span {
    text-decoration-color: var(--color-border-strong);
  }

  &:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 2px;
    border-radius: 6px;
  }

  @media (max-width: 560px) {
    min-height: 40px;

    > svg:first-child {
      display: none;
    }

    > span {
      text-decoration-color: var(--color-border-strong);
    }
  }
`

/** One that opens a panel under the row: its arrow turns while it is open. */
export const quietToggle = css`
  > svg:last-child {
    margin-left: -3px;
    transition:
      color var(--motion),
      transform 240ms var(--ease-out);
  }

  &[aria-expanded='true'] > svg:last-child {
    transform: rotate(180deg);
  }

  @media (prefers-reduced-motion: reduce) {
    > svg:last-child {
      transition: none;
    }
  }
`
