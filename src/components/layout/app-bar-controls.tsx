import styled from 'styled-components'
import { Link } from 'react-router-dom'
import {
  kitTransition,
  edgeTransition,
  glassButton,
  glassButtonHover,
} from 'components/ui/kit-styles'

/*
 * App bar controls (DESIGN.md, Surfaces and controls). The chain chip and
 * the theme menu are SelectMenus; these are the rest.
 */

/** 38px round ghost button for the app bar (help, menu). */
export const BarIconButton = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  /* A round 38px target: it never shrinks where the bar is tight. */
  flex: 0 0 auto;
  width: 38px;
  height: 38px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: var(--radius-pill);
  background: transparent;
  color: var(--color-muted);
  cursor: pointer;
  transition:
    background var(--motion),
    color var(--motion),
    border-color var(--motion);

  &:hover {
    color: var(--color-text);
    background: var(--color-raised);
  }

  &[aria-expanded='true'] {
    color: var(--color-text);
    background: var(--color-raised);
    border-color: var(--color-border);
  }
`

/*
 * Connect, while no wallet is connected: the bar's one call to action, on
 * glass so that the page's own main button leads. Icon only on phones, a 38px circle.
 */
export const BarConnectButton = styled.button`
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  height: 38px;
  padding: 0 16px 0 13px;
  border-radius: var(--radius-pill);
  ${glassButton}
  font-family: var(--font-sans);
  font-size: var(--fs-small);
  line-height: 16px;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
  transition: ${kitTransition('box-shadow')}, ${edgeTransition};

  svg {
    flex: 0 0 auto;
  }

  &:hover,
  &:focus-visible {
    ${glassButtonHover}
  }

  @media (max-width: 600px) {
    width: 38px;
    padding: 0;
  }
`

/*
 * Connected: one pill holding the account avatar (it opens the
 * account menu: balance, notifications, disconnect) and the short address
 * (it opens the profile). Phones keep the avatar only.
 */
export const BarAccountPill = styled.div`
  display: inline-flex;
  align-items: center;
  gap: 2px;
  height: 38px;
  padding: 0 4px 0 2px;
  border: 1px solid var(--glass-border);
  border-radius: var(--radius-pill);
  background: var(--glass);
  transition: border-color var(--motion);

  &:hover {
    border-color: var(--color-border-strong);
  }

  @media (max-width: 600px) {
    padding: 0 2px;
  }
`

export const BarAccountAddress = styled(Link)`
  display: inline-flex;
  align-items: center;
  height: 30px;
  padding: 0 10px 0 8px;
  border-radius: var(--radius-pill);
  color: var(--color-text);
  font-family: var(--font-mono);
  font-size: 12.5px;
  line-height: 16px;
  font-weight: 500;
  letter-spacing: -0.01em;
  text-decoration: none;
  transition:
    background var(--motion),
    color var(--motion);

  &:hover {
    color: var(--color-text);
    background: var(--color-raised);
  }

  @media (max-width: 600px) {
    display: none;
  }
`
