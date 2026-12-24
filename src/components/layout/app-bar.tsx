import React, {
  useState,
  useCallback,
  useContext,
  useMemo,
  useEffect,
} from 'react'
import styled, { css } from 'styled-components'
import { smallScreenStyle } from 'styles/small-screen-style'
import { useWeb3Context } from 'hooks/use-web3-context'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { Dropdown } from 'components/ui'
import { useAppKit } from '@reown/appkit/react'
import { NETWORKS_INFO } from 'config/networks'
import { SUPPORTED_CHAINS } from 'config/chains'
import Identicon from 'components/identicon'
import CurateWordmark from 'assets/images/curate-v2-wordmark.svg'
import AppMenu from 'components/layout/app-menu'
import Help from 'components/layout/help'
import ThemeMenu from 'components/layout/theme-menu'
import { SiteSearchButton, useSiteSearch } from 'components/layout/site-search'
import {
  BarAccountAddress,
  BarAccountPill,
  BarConnectButton,
  BarIconButton,
} from 'components/layout/app-bar-controls'
import { defaultTcrAddresses, type validChains } from 'config/tcr-addresses'
import { StakeContext } from 'contexts/stake-context'
import useUrlChainId from 'hooks/use-url-chain-id'
import { warmFactory } from 'bootstrap/app-router'
import { CurateIcon } from 'components/curate/icons'
import ChainLogo from 'components/chain-logo'
import {
  ChainStack,
  MAIN_ID,
  SelectMenu,
  type SelectMenuOption,
  truncateMiddle,
} from 'components/curate/primitives'
import { MAINNET_CHAIN_IDS, TESTNET_CHAIN_IDS } from 'pages/dashboard/view'
import { saveChainId, useLaunchChainId, useSavedChainId } from './launch-chain'

/*
 * App bar (DESIGN.md, Page and bar): a full-width sticky bar. Transparent at
 * the top of the page; once the page scrolls it takes a blurred, translucent
 * fill of the page's own colour and a hairline bottom edge. It
 * never floats or turns into a pill. Logo, primary navigation (search's
 * magnifier first inside it; ⌘K anywhere), chain chip, Connect (or the
 * account pill), theme menu, help. On phones the navigation moves under the
 * menu button and the magnifier stays in the bar, beside the logo.
 */
const Container = styled.header`
  position: sticky;
  top: 0;
  z-index: 50;
  width: 100%;
  border-bottom: 1px solid transparent;
  background: transparent;
  transition:
    background-color 240ms var(--ease-in-out),
    border-color 240ms var(--ease-in-out);

  &[data-scrolled='true'] {
    border-bottom-color: var(--glass-border);
    /* A solid fill first: a browser without color-mix() (iOS before 16.2,
       Chrome before 111) drops the next line and keeps this one. */
    background: var(--stage);
    background: color-mix(in srgb, var(--stage) 82%, transparent);
    -webkit-backdrop-filter: blur(16px);
    backdrop-filter: blur(16px);
  }
`

const Row = styled.div`
  display: flex;
  align-items: center;
  gap: 16px;
  height: var(--app-bar-height);
  max-width: var(--page-max-width);
  margin: 0 auto;
  padding: 0 var(--horizontal-padding);

  ${smallScreenStyle(
    () => css`
      gap: 8px;
    `,
  )}

  /* The smallest phones: the seven controls close up, so the last one stays
     on the screen. */
  @media (max-width: 359px) {
    gap: 2px;
    padding: 0 10px;
  }
`

const LeftGroup = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
  min-width: 0;

  ${smallScreenStyle(
    () => css`
      flex: 0 0 auto;
    `,
  )}

  @media (max-width: 359px) {
    gap: 2px;
  }
`

/*
 * Phones: the pill, and the magnifier inside it, fold away, so the
 * magnifier stands in the bar beside the logo; search stays one tap away.
 * Elsewhere the pill's own magnifier is the one.
 */
const PhoneSearch = styled.span`
  display: none;

  ${smallScreenStyle(
    () => css`
      display: contents;
    `,
  )}
`

const MobileMenuWrapper = styled.div`
  display: none;

  ${smallScreenStyle(
    () => css`
      display: block;
    `,
  )}
`

const RightGroup = styled.div`
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
  flex: 1;
  /* never narrower than its controls: the nav moves aside instead of
     sliding under them */
  min-width: max-content;

  @media (max-width: 359px) {
    gap: 1px;
  }
`

const MobileNavMenu = styled.nav`
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 220px;
  padding: 6px;
`

/* Phone menu rows; the current section sits on the selectors' thumb. */
const MobileMenuLink = styled(Link)<{ $active?: boolean }>`
  position: relative;
  display: flex;
  align-items: center;
  min-height: 40px;
  padding: 0 12px;
  border-radius: 10px;
  color: ${({ $active }) =>
    $active ? 'var(--color-text)' : 'var(--color-muted)'};
  background: ${({ $active }) => ($active ? 'var(--thumb)' : 'transparent')};
  box-shadow: ${({ $active }) => ($active ? 'var(--thumb-shadow)' : 'none')};
  text-decoration: none;
  font-size: var(--fs-body);
  font-weight: 500;
  white-space: nowrap;
  transition:
    background var(--motion),
    color var(--motion);

  &:hover {
    color: var(--color-text);
    background: ${({ $active }) =>
      $active ? 'var(--thumb)' : 'var(--hover-fill)'};
  }
`

const LogoLink = styled(Link)`
  display: flex;
  align-items: center;
  color: var(--color-text);
  transition: opacity var(--motion);

  /* The logo dims; it never takes the link colour the global a:hover rule
     would give it (that rule outranks the colour above). */
  &:hover {
    color: var(--color-text);
    opacity: 0.8;
  }

  /* 40px tall, the size Kleros v2 gives its header logo: a 40px mark and
     16px capitals. */
  svg {
    display: block;
    flex: 0 0 auto;
    height: 40px;
    width: auto;
  }

  /* Phones: keep only the hexagon mark (the first 36 of 145 units). */
  @media (max-width: 600px) {
    width: 36px;
    overflow: hidden;

    svg {
      width: 145px;
      max-width: none;
    }
  }
`

/*
 * The tag gives way where the bar is tight, as the chain chip's name does:
 * between 901 and 1099px the nav is back but the room beside the logo is
 * not (the tag slid under the nav), and on narrow tablets it pushed the
 * bar's last controls off the screen. Phones show only the logo's mark.
 */
const StakeTag = styled.span`
  margin-left: 8px;
  padding: 2px 8px;
  border: 1px solid var(--glass-border);
  border-radius: var(--radius-pill);
  color: var(--color-muted);
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: var(--tracking-label);
  text-transform: uppercase;

  @media (max-width: 700px), (min-width: 901px) and (max-width: 1099px) {
    display: none;
  }
`

/*
 * Skip link (WCAG 2.4.1): the first stop of every page, shown only while
 * focused; it moves focus past the bar to the page's main region (Page).
 */
const SkipLink = styled.a`
  position: absolute;
  top: -60px;
  left: 16px;
  z-index: 1;
  padding: 8px 14px;
  border-radius: var(--radius-pill);
  background: var(--color-primary-fill);
  color: var(--color-on-primary);
  font-size: var(--fs-small);
  line-height: var(--lh-small);
  font-weight: 500;
  text-decoration: none;

  &:focus {
    top: 12px;
    color: var(--color-on-primary);
  }
`

/** Moves focus to the page's main region, without touching the URL. */
const skipToContent = (event: React.MouseEvent<HTMLAnchorElement>) => {
  event.preventDefault()
  const main = document.querySelector<HTMLElement>(`#${MAIN_ID}`)
  if (!main) return
  // Focusable for this jump only (primitives.tsx Page says why).
  main.setAttribute('tabindex', '-1')
  main.addEventListener('blur', () => main.removeAttribute('tabindex'), {
    once: true,
  })
  main.focus()
}

/*
 * Connect keeps its label everywhere but phones, where it is a 38px
 * circle (the label stays for screen readers).
 */
const ConnectLabel = styled.span`
  @media (max-width: 600px) {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
  }
`

/*
 * The chain chip gives way first: on phones and between 901 and 1099px
 * (the nav is back but the bar is narrow) it shows only its mark, the
 * chosen chain's logo or, for "All chains", the Ethereum and Gnosis marks
 * together, next to its chevron. Its name stays the accessible name and
 * the tooltip.
 */
const ChainSlot = styled.span`
  display: contents;

  @media (max-width: 600px), (min-width: 901px) and (max-width: 1099px) {
    [data-part='value'] {
      display: none;
    }
  }
`

/** The scope value for "All chains" (no `chain` param). */
const ALL_SCOPE = 'all'
const ALL_CHAINS = 'All chains'

const AppBar = () => {
  const web3Context = useWeb3Context()
  const { open } = useAppKit()
  const isPermanent = useContext(StakeContext)?.isPermanent
  const navigate = useNavigate()
  const location = useLocation()
  const { networkId } = web3Context

  const urlChainId = useUrlChainId()
  const search = useSiteSearch()

  // Persist URL chain so non-chain-aware pages can restore it
  useEffect(() => {
    if (urlChainId) saveChainId(urlChainId)
  }, [urlChainId])

  const savedChainId = useSavedChainId()

  const displayedChainId = urlChainId ?? savedChainId ?? networkId
  const launchChainId = useLaunchChainId()
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [helpDropdownOpen, setHelpDropdownOpen] = useState(false)

  /*
   * Browse is a scoped page: the chip shows and sets its `?chain=` scope, so
   * the bar and the page never disagree. "All chains" (no `chain` param)
   * means Ethereum and Gnosis; Sepolia is a testnet, listed apart and picked
   * on its own (DESIGN.md, Data rules). The dashboard, the review page and a
   * profile set their scope with their own control, next to what it scopes,
   * so the bar does not repeat it there.
   */
  const isDashboard = location.pathname === '/'
  const isReview = location.pathname === '/review'
  const isProfile = location.pathname.startsWith('/address/')
  const isBrowse = location.pathname === '/browse'
  const isScoped = isBrowse
  const showChainMenu = !isDashboard && !isReview && !isProfile
  const scopeChainIds = useMemo(
    () =>
      new URLSearchParams(location.search)
        .get('chain')
        ?.split(',')
        .map(Number)
        .filter((chainId) =>
          SUPPORTED_CHAINS.some((chain) => Number(chain.id) === chainId),
        ) ?? [],
    [location.search],
  )
  const scopeChainId = scopeChainIds.length === 1 ? scopeChainIds[0] : null
  const currentChainInfo =
    NETWORKS_INFO[
      (isScoped ? scopeChainId : displayedChainId) as keyof typeof NETWORKS_INFO
    ]
  const scopeLabel =
    scopeChainIds.length === 0
      ? ALL_CHAINS
      : scopeChainIds.length === 1
        ? currentChainInfo?.name || 'Select chain'
        : `${scopeChainIds.length} chains`

  const handleScopeSelect = useCallback(
    (chainId: number | null) => {
      const next = new URLSearchParams(location.search)
      if (chainId) next.set('chain', String(chainId))
      else next.delete('chain')
      next.delete('page')
      const search = next.toString()
      // Browse keeps each filter step in the history.
      navigate(`${location.pathname}${search ? `?${search}` : ''}`)
    },
    [location.search, location.pathname, navigate],
  )

  const handleChainSelect = useCallback(
    (chainId: number) => {
      if (isScoped) {
        handleScopeSelect(chainId)
        return
      }
      if (chainId === displayedChainId) return
      const nextTcr = defaultTcrAddresses[chainId as validChains]
      if (!nextTcr) return
      saveChainId(chainId)

      // A page with no chain in its address (the guide, a profile) only
      // remembers the choice, which its launch links follow: it is not left
      // for that chain's list of lists.
      if (!urlChainId) return

      // Only navigate — useTcrNetwork handles the wallet switch when the
      // new page mounts, avoiding a double switchChain prompt.
      const factoryMatch = location.pathname.match(
        /^\/(factory(?:-permanent)?|launch)\//,
      )
      if (factoryMatch) navigate(`/${factoryMatch[1]}/${chainId}`)
      else navigate(`/tcr/${chainId}/${nextTcr}`)
    },
    [
      navigate,
      displayedChainId,
      handleScopeSelect,
      isScoped,
      location.pathname,
      urlChainId,
    ],
  )

  const chainOptions = useMemo(() => {
    const chains: SelectMenuOption<string>[] = SUPPORTED_CHAINS.flatMap(
      (chain) => {
        const info = NETWORKS_INFO[chain.id as keyof typeof NETWORKS_INFO]
        if (!info) return []
        const testnet = TESTNET_CHAIN_IDS.includes(Number(chain.id))
        return [
          {
            value: String(chain.id),
            label: info.name,
            icon: <ChainLogo chainId={Number(chain.id)} size={18} />,
            tag: testnet ? 'testnet' : undefined,
          },
        ]
      },
    )
    // Testnets close the list, under a hairline.
    const mainnets = chains.filter((option) => !option.tag)
    const testnets = chains
      .filter((option) => option.tag)
      .map((option, index) => ({ ...option, divider: index === 0 }))
    const all: SelectMenuOption<string>[] = isScoped
      ? [
          {
            value: ALL_SCOPE,
            label: ALL_CHAINS,
            hint: mainnets.map((option) => option.label).join(' and '),
            icon: <ChainStack chainIds={MAINNET_CHAIN_IDS} size={18} />,
          },
        ]
      : []
    return [...all, ...mainnets, ...testnets]
  }, [isScoped])

  const chainValue = isScoped
    ? scopeChainIds.length === 0
      ? ALL_SCOPE
      : scopeChainIds.length === 1
        ? String(scopeChainIds[0])
        : ''
    : String(displayedChainId ?? '')

  const chainMenuLabel = isBrowse ? 'Filter lists by chain' : 'Chain'

  const account =
    web3Context.active && web3Context.account ? web3Context.account : null

  const mobileMenuOverlay = (
    <MobileNavMenu aria-label="Main">
      <MobileMenuLink
        to="/"
        $active={location.pathname === '/'}
        onClick={() => setMobileMenuOpen(false)}
      >
        Dashboard
      </MobileMenuLink>
      <MobileMenuLink
        to="/review"
        $active={location.pathname === '/review'}
        onClick={() => setMobileMenuOpen(false)}
      >
        Review
      </MobileMenuLink>
      <MobileMenuLink
        to="/browse"
        $active={
          location.pathname === '/browse' ||
          location.pathname.startsWith('/tcr/')
        }
        onClick={() => setMobileMenuOpen(false)}
      >
        Browse
      </MobileMenuLink>
      <MobileMenuLink
        to={`/launch/${launchChainId}`}
        $active={
          location.pathname.startsWith('/launch') ||
          location.pathname.startsWith('/factory')
        }
        onClick={() => setMobileMenuOpen(false)}
        onMouseEnter={warmFactory}
      >
        Launch a list
      </MobileMenuLink>
      {account && (
        <MobileMenuLink
          to={`/address/${account}`}
          $active={location.pathname.startsWith('/address/')}
          onClick={() => setMobileMenuOpen(false)}
        >
          Your profile
        </MobileMenuLink>
      )}
    </MobileNavMenu>
  )

  return (
    <Container data-scrolled={scrolled}>
      <SkipLink href={`#${MAIN_ID}`} onClick={skipToContent}>
        Skip to content
      </SkipLink>
      <Row>
        <LeftGroup>
          <MobileMenuWrapper>
            <Dropdown
              overlay={mobileMenuOverlay}
              trigger={['click']}
              placement="bottomLeft"
              visible={mobileMenuOpen}
              onVisibleChange={setMobileMenuOpen}
            >
              <BarIconButton
                type="button"
                aria-label="Open menu"
                aria-expanded={mobileMenuOpen}
              >
                <CurateIcon name="menu" size={20} />
              </BarIconButton>
            </Dropdown>
          </MobileMenuWrapper>
          <LogoLink to="/" aria-label="Kleros Curate, dashboard">
            <CurateWordmark aria-hidden />
            {isPermanent && <StakeTag>Stake</StakeTag>}
          </LogoLink>
          <PhoneSearch>
            <SiteSearchButton place="bar" onClick={search.show} />
          </PhoneSearch>
        </LeftGroup>
        <AppMenu onSearch={search.show} />
        <RightGroup>
          {showChainMenu && (
            <ChainSlot>
              <SelectMenu<string>
                appearance="chip"
                align="end"
                label={chainMenuLabel}
                title={chainMenuLabel}
                heading={isScoped ? 'Chains' : 'Chain'}
                value={chainValue}
                placeholder={isScoped ? scopeLabel : 'Select chain'}
                options={chainOptions}
                menuWidth={232}
                renderValue={(option) => option?.label ?? scopeLabel}
                onChange={(next) =>
                  isScoped && next === ALL_SCOPE
                    ? handleScopeSelect(null)
                    : handleChainSelect(Number(next))
                }
              />
            </ChainSlot>
          )}
          {account ? (
            <BarAccountPill>
              <Identicon />
              <BarAccountAddress
                to={`/address/${account}`}
                title="Open profile"
              >
                {truncateMiddle(account)}
              </BarAccountAddress>
            </BarAccountPill>
          ) : (
            <BarConnectButton
              type="button"
              onClick={() => open({ view: 'Connect' })}
            >
              <CurateIcon name="wallet" size={16} />
              <ConnectLabel>Connect</ConnectLabel>
            </BarConnectButton>
          )}
          <ThemeMenu />
          <Dropdown
            trigger={['click']}
            visible={helpDropdownOpen}
            onVisibleChange={setHelpDropdownOpen}
            placement="bottomRight"
            overlay={<Help />}
          >
            <BarIconButton
              type="button"
              aria-label="Help"
              aria-haspopup="menu"
              aria-expanded={helpDropdownOpen}
              title="Help"
            >
              <CurateIcon name="help" size={19} />
            </BarIconButton>
          </Dropdown>
        </RightGroup>
      </Row>
      {search.dialog}
    </Container>
  )
}

export default AppBar
