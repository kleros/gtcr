import React from 'react'
import { Link } from 'react-router-dom'
import styled, { css } from 'styled-components'
import { CurateIcon } from 'components/curate/icons'
import TelegramIcon from 'assets/icons/telegram.svg'
import BugIcon from 'assets/icons/bug.svg'
import EthIcon from 'assets/icons/eth.svg'

/* The help menu: rows like SelectMenu's. The guide first, then outside help. */
const Container = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 232px;
  padding: 6px;
`

const row = css`
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 38px;
  padding: 0 12px;
  border-radius: 10px;
  color: var(--color-muted);
  font-size: var(--fs-small);
  line-height: var(--lh-small);
  font-weight: 500;
  text-decoration: none;
  cursor: pointer;
  transition:
    background var(--motion),
    color var(--motion);

  &:hover,
  &:focus-visible {
    color: var(--color-text);
    background: var(--hover-fill);
  }

  &:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: -2px;
  }

  &:hover svg {
    fill: var(--color-text);
  }
`

const GuideRow = styled(Link)`
  ${row}
`

const OutsideRow = styled.a`
  ${row}
`

const Icon = styled.svg`
  width: 16px;
  height: 16px;
  flex-shrink: 0;
  fill: var(--color-muted);
  transition: fill var(--motion);
`

const OUTSIDE = [
  {
    text: 'Ask on Telegram',
    Icon: TelegramIcon,
    url: 'https://t.me/KlerosCurate',
  },
  {
    text: 'Report a bug',
    Icon: BugIcon,
    url: 'https://github.com/kleros/gtcr/issues',
  },
  {
    text: 'What a wallet is',
    Icon: EthIcon,
    url: 'https://ethereum.org/wallets/',
  },
]

/*
 * The rows, for the bar's Help menu and, on phones, for the menu that takes
 * its place there: menu items in the one, plain links in the other.
 */
export const HelpRows = ({ menu = false }: { menu?: boolean }) => {
  const item = menu ? ({ role: 'menuitem', tabIndex: -1 } as const) : {}
  return (
    <>
      <GuideRow to="/guide" {...item}>
        <CurateIcon name="policy" size={16} />
        How Curate works
      </GuideRow>
      {OUTSIDE.map(({ text, Icon: Glyph, url }) => (
        <OutsideRow
          href={url}
          key={text}
          target="_blank"
          rel="noopener noreferrer"
          {...item}
        >
          <Icon as={Glyph} aria-hidden />
          {text}
        </OutsideRow>
      ))}
    </>
  )
}

/*
 * A menu of links: the Help button announces one, and ui/Dropdown gives
 * menu items their keys (the arrows, Home and End move between them, Escape
 * closes). Items are reached by the arrows, not by Tab.
 */
const Help: React.FC = () => (
  <Container role="menu" aria-label="Help">
    <HelpRows menu />
  </Container>
)

export default Help
