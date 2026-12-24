import React, {
  lazy,
  Suspense,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import styled from 'styled-components'
import { useLocation, useSearchParams, useParams } from 'react-router-dom'
import Loading from 'components/loading'
import { MAIN_ID, Small, Surface } from 'components/curate/primitives'
import useUrlChainId from 'hooks/use-url-chain-id'
import { usePolicyHistory } from 'hooks/use-policy-history'
import type { PolicyListKind } from 'utils/fetch-policy-history'
import { parseIpfs } from 'utils/ipfs-parse'
import { getAllowedAttachmentUrl } from 'utils/url-validation'
import { formatPolicyDate } from 'utils/format-updated-ago'
import Header from './header'
import { pdfZoom } from './zoom'

const FileViewer = lazy(() =>
  import('@kleros/ui-components-library').then((m) => ({
    default: m.FileViewer,
  })),
)

/*
 * The page while a file is open: the list or the entry under it is hidden,
 * its main region with it. As wide as any page, and as tall as the window,
 * so the document is the one thing that scrolls and the way back never
 * leaves the screen.
 */
const Container = styled.main.attrs({ id: MAIN_ID })`
  display: flex;
  flex-direction: column;
  gap: 14px;
  width: 100%;
  max-width: var(--page-max-width);
  margin: 0 auto;
  padding: 20px var(--horizontal-padding) 32px;

  &:focus {
    outline: none;
  }
`

/*
 * The document. The viewer is the Kleros component library's. What it marks
 * important sits in a cascade layer, which no rule here can win against, so
 * its colours are set through the properties those rules read, and the few
 * other things it fixes are worked around where they show.
 */
const Sheet = styled(Surface)`
  --klerosUIComponentsWhiteBackground: var(--color-surface);
  --klerosUIComponentsLightBackground: var(--color-raised);
  --klerosUIComponentsPrimaryText: var(--color-text);
  --klerosUIComponentsSecondaryText: var(--color-muted);
  --klerosUIComponentsImageCheckerColor: transparent;
  --color-klerosUIComponentsWhiteBackground: var(--color-surface);
  --color-klerosUIComponentsLightBackground: var(--color-raised);
  --color-klerosUIComponentsPrimaryText: var(--color-text);
  --color-klerosUIComponentsSecondaryText: var(--color-muted);

  max-height: max(420px, calc(100vh - var(--app-bar-height) - 118px));
  max-height: max(420px, calc(100dvh - var(--app-bar-height) - 118px));
  overflow: auto;
  scrollbar-gutter: stable;
  scrollbar-width: thin;

  /* The library's own frame: this one scrolls in its place. */
  > div {
    max-height: none;
    overflow: visible;
    border-radius: 0;
    box-shadow: none;
  }

  /* A picture is as wide as the sheet, without the library's side padding,
     and its transparent parts alone show the checkerboard. */
  > div:has(#image-renderer) {
    overflow: hidden;
  }

  #image-renderer {
    width: calc(100% + 48px);
    margin: 0 -24px;
  }

  #image-img {
    background: repeating-conic-gradient(
        var(--color-raised) 0 25%,
        transparent 0 50%
      )
      0 0 / 20px 20px;
  }

  #pdf-controls {
    --color-klerosUIComponentsPrimaryText: var(--color-muted);
    gap: 2px;
    padding: 4px 8px;
    border-bottom: 1px solid var(--glass-border);
    /* Over the library's translucent colour: the pages pass under it. */
    background-image: linear-gradient(
      var(--color-surface),
      var(--color-surface)
    );
    box-shadow: none;
  }

  #pdf-controls > :is(a, button) {
    width: 34px;
    height: 34px;
    margin: 0;
    border-radius: var(--radius-sm);
    background: transparent;
    box-shadow: none;
  }

  #pdf-controls > :is(a, button):hover:not(:disabled) {
    --color-klerosUIComponentsPrimaryText: var(--color-text);
    background: var(--color-raised);
  }

  #pdf-controls > :is(a, button):focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: -2px;
  }

  #pdf-page-info {
    color: var(--color-muted);
    font-size: 12px;
  }

  @media (max-width: 560px) {
    max-height: max(420px, calc(100vh - var(--app-bar-height) - 150px));
    max-height: max(420px, calc(100dvh - var(--app-bar-height) - 150px));
  }

  @media (pointer: coarse) {
    #pdf-controls > :is(a, button) {
      width: 42px;
      height: 42px;
    }
  }
`

const LoaderContainer = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 320px;
  padding: 24px;
`

const Past = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 4px 20px;
  padding: 10px 16px;
  border: 1px solid color-mix(in srgb, var(--status-contested) 40%, transparent);
  border-radius: var(--radius);
  background: color-mix(in srgb, var(--status-contested) 9%, transparent);
  color: var(--color-text);
  font-size: 14px;
  line-height: 22px;

  button {
    padding: 3px 0;
    border: 0;
    background: none;
    color: var(--color-primary);
    font: inherit;
    font-weight: 500;
    cursor: pointer;
  }

  button:hover {
    text-decoration: underline;
  }

  button:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 2px;
    border-radius: 4px;
  }
`

/** The library draws its toolbar as bare icons: these say what they do. */
const CONTROLS: Record<string, string> = {
  'pdf-download': 'Download',
  'pdf-zoom-out': 'Zoom out',
  'pdf-zoom-in': 'Zoom in',
  'pdf-zoom-reset': 'Reset the zoom',
  'pdf-toggle-pagination': 'One page at a time, or all of them',
}

const useNamedControls = (sheet: React.RefObject<HTMLElement>) => {
  useEffect(() => {
    const element = sheet.current
    if (!element || typeof MutationObserver === 'undefined') return undefined
    const name = () => {
      for (const [id, label] of Object.entries(CONTROLS)) {
        const control = element.querySelector(`#${id}`)
        if (control && control.getAttribute('aria-label') !== label) {
          control.setAttribute('aria-label', label)
          control.setAttribute('title', label)
        }
      }
    }
    name()
    const observer = new MutationObserver(name)
    observer.observe(element, { childList: true, subtree: true })
    return () => observer.disconnect()
  }, [sheet])
}

/** The sheet's width, followed when it really changes (a phone turned). */
const useSheetWidth = (sheet: React.RefObject<HTMLElement>) => {
  const [width, setWidth] = useState<number>()
  useLayoutEffect(() => {
    const measure = () => {
      const next = sheet.current?.clientWidth ?? 0
      setWidth((was) =>
        was !== undefined && Math.abs(was - next) < 80 ? was : next,
      )
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [sheet])
  return width
}

const Document = ({ url }: { url: string }) => {
  const sheet = useRef<HTMLDivElement>(null)
  useNamedControls(sheet)
  const width = useSheetWidth(sheet)
  const config = useMemo(
    () => ({
      header: { disableHeader: true, disableFileName: true },
      pdfZoom: { defaultZoom: pdfZoom(width), zoomJump: 0.15 },
      pdfVerticalScrollByDefault: true,
    }),
    [width],
  )
  return (
    <Sheet ref={sheet} $padding="none">
      <Suspense
        fallback={
          <LoaderContainer>
            <Loading inline />
          </LoaderContainer>
        }
      >
        {/* The viewer takes its zoom once: a new width is a new viewer. */}
        {width !== undefined && (
          <FileViewer key={width} url={url} config={config} />
        )}
      </Suspense>
    </Sheet>
  )
}

/**
 * In-app attachment display used to render policies and evidence files
 * without leaving the app. Driven by URL params:
 *   - `attachment` (required): the IPFS-resolved URL to display.
 *   - `isPolicy`: marks the attachment as a policy document (names it so and
 *     shows the "Past versions" button).
 *   - `policyTx`: the MetaEvidence transaction hash that published this
 *     policy. When present, used to look up the entry in the history to
 *     show start/end dates and offer the current policy.
 */
const AttachmentDisplay: React.FC<{
  /** The list's kind, once its page knows it: the policy history waits. */
  policyKind?: PolicyListKind
}> = ({ policyKind }) => {
  const [searchParams, setSearchParams] = useSearchParams()
  // Kept on each switch of policy, so Back still steps back to the page.
  const { state } = useLocation()
  const { tcrAddress } = useParams<{ tcrAddress: string }>()
  const chainId = useUrlChainId()

  const url = searchParams.get('attachment')
  const safeUrl = getAllowedAttachmentUrl(url)
  const policyTx = searchParams.get('policyTx')

  // Only fetch history when a past policy is being viewed (policyTx is set).
  // This avoids the multi-second chain scan for the common case where users
  // open a list's policy — the dialog fetches on demand.
  const { data: historyData } = usePolicyHistory(
    policyTx ? tcrAddress : undefined,
    chainId ?? undefined,
    policyKind,
  )

  const pastPolicyInfo = useMemo(() => {
    if (!url || !policyTx || !historyData) return null

    const matchedEntry = historyData.find((e) => e.txHash === policyTx)
    if (!matchedEntry || matchedEntry.endDate === null) return null

    const currentEntry = historyData.find((e) => e.endDate === null)
    return {
      startDate: formatPolicyDate(matchedEntry.startDate),
      endDate: formatPolicyDate(matchedEntry.endDate),
      currentPolicyURL: currentEntry ? parseIpfs(currentEntry.policyURI) : null,
    }
  }, [url, policyTx, historyData])

  const handleViewCurrent = () => {
    const currentPolicyURL = pastPolicyInfo?.currentPolicyURL
    if (!currentPolicyURL) return
    setSearchParams(
      (prev) => {
        const newParams = new URLSearchParams(prev)
        newParams.set('attachment', currentPolicyURL)
        newParams.delete('policyTx')
        newParams.set('isPolicy', 'true')
        return newParams
      },
      { replace: true, state },
    )
  }

  // An address the viewer will not load (no value, or not on the IPFS
  // gateway) still offers the way back.
  if (!safeUrl)
    return (
      <Container>
        <Header policyKind={policyKind} />
        <Small as="p" $muted>
          This file cannot be shown here.
        </Small>
      </Container>
    )

  return (
    <Container>
      <Header policyKind={policyKind} fileUrl={safeUrl} />
      {pastPolicyInfo && (
        <Past role="note">
          <span>
            A past version, in force from {pastPolicyInfo.startDate} to{' '}
            {pastPolicyInfo.endDate}.
          </span>
          {pastPolicyInfo.currentPolicyURL && (
            <button type="button" onClick={handleViewCurrent}>
              Read the current one
            </button>
          )}
        </Past>
      )}
      <Document url={safeUrl} />
    </Container>
  )
}

export default AttachmentDisplay
