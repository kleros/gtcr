import React, {
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import styled from 'styled-components'
import { ErrorBoundaryContext } from 'react-error-boundary'
import useDocumentHead from 'hooks/use-document-head'
import { CurateIcon } from 'components/curate/icons'
import {
  Button,
  ButtonLink,
  Label,
  Page,
  StatusDot,
} from 'components/curate/primitives'
import { reveal } from 'components/curate/motion/reveal'

/*
 * Error page: one centred moment. The code is the display figure; one line
 * says what happened (the caller's message, if it has one, sits quietly
 * under it); one action leads home. A
 * 404 also names the path that was asked for, so the reader can see a typo.
 *
 * As the app's crash screen (an error boundary's fallback) the way home
 * also clears the boundary: otherwise the URL would change while the same
 * error stayed on screen.
 *
 * The page names itself in the document title, and a 4xx page (nothing to
 * find at this URL) asks search engines not to index it while it is shown.
 */

/*
 * The stage fills the viewport between what sits above it (the app bar) and
 * the footer, and not a pixel more: both are measured (useFitViewport), as
 * the footer stacks on phones and the crash screen has neither. Until then
 * it assumes the desktop bar and footer, 65px each.
 */
const Stage = styled(Page)`
  display: grid;
  place-items: center;
  min-height: calc(100vh - var(--above, 65px) - var(--below, 65px));
  min-height: calc(100svh - var(--above, 65px) - var(--below, 65px));
  padding-top: 32px;
  padding-bottom: 64px;
`

const Moment = styled.div`
  position: relative;
  isolation: isolate;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  width: 100%;
  max-width: 620px;
  text-align: center;

  > * {
    ${reveal}
  }
`

const Code = styled.p`
  margin: 0 0 6px;
  color: var(--color-text);
  font-family: var(--font-display);
  font-size: clamp(88px, 9vw + 32px, 152px);
  line-height: 0.9;
  font-weight: 500;
  letter-spacing: -0.05em;
`

const Eyebrow = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 10px;
  height: 30px;
  padding: 0 14px 0 12px;
  border: 1px solid var(--glass-border);
  border-radius: var(--radius-pill);
  background: var(--color-raised);
`

const Title = styled.h1<{ $display?: boolean }>`
  margin: 0;
  max-width: 22ch;
  color: var(--color-text);
  font-family: var(--font-display);
  font-size: ${({ $display }) =>
    $display ? 'var(--fs-display)' : 'clamp(24px, 1vw + 18px, 30px)'};
  line-height: ${({ $display }) => ($display ? 'var(--lh-display)' : '1.15')};
  font-weight: 500;
  letter-spacing: -0.03em;
  text-wrap: balance;
`

const Message = styled.p`
  margin: 0;
  max-width: 52ch;
  color: var(--color-muted);
  font-size: var(--fs-body-lg);
  line-height: var(--lh-body-lg);
  overflow-wrap: anywhere;
  text-wrap: pretty;
`

const Tip = styled.p`
  margin: 0;
  max-width: 52ch;
  color: var(--color-faint);
  font-size: var(--fs-small);
  line-height: var(--lh-small);
`

const Path = styled.code`
  display: inline-block;
  max-width: 100%;
  padding: 4px 10px;
  border-radius: var(--radius-sm);
  background: var(--color-raised);
  box-shadow: inset 0 0 0 1px var(--glass-border);
  color: var(--color-muted);
  font-family: var(--font-mono);
  font-size: 12px;
  line-height: 16px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`

const Unseen = styled.span`
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
`

const Action = styled.div`
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px;
  margin-top: 14px;

  a svg {
    transform: rotate(-90deg);
    transition: transform 240ms var(--ease-out);
  }

  a:hover svg {
    transform: rotate(-90deg) translateY(2px);
  }
`

interface ErrorPageProps {
  code?: string | null
  title?: string | null
  message?: string | null
  tip?: string | React.ReactNode | null
  /** Runs before the way home navigates (e.g. to reset a crashed view). */
  onHome?: () => void
  /** A failed read that may answer now: offers "Try again" beside home. */
  onRetry?: () => void
  /**
   * The dot beside a word code: amber for a failure (the default), blue for
   * a state that resolves by itself (an entry still being indexed).
   */
  tone?: 'contested' | 'window'
  /** Where the main way out leads, if not the dashboard. */
  home?: { to: string; label: string }
}

/** "noindex" while a 4xx page is shown; the previous value comes back after. */
const useNoIndex = (active: boolean) => {
  useEffect(() => {
    if (!active) return
    let meta = document.querySelector<HTMLMetaElement>('meta[name="robots"]')
    const previous = meta?.getAttribute('content') ?? null
    if (!meta) {
      meta = document.createElement('meta')
      meta.setAttribute('name', 'robots')
      document.head.append(meta)
    }
    meta.setAttribute('content', 'noindex')
    const node = meta
    return () => {
      if (previous === null) node.remove()
      else node.setAttribute('content', previous)
    }
  }, [active])
}

/**
 * Measures what sits above the stage and the footer below it, so the stage
 * can fill the rest of the viewport exactly; follows resizes.
 */
const useFitViewport = () => {
  const stage = useRef<HTMLElement>(null)
  const [fit, setFit] = useState<{ above: number; below: number }>()
  useLayoutEffect(() => {
    const node = stage.current
    if (!node) return
    const footer = document.querySelector('footer')
    const read = () => {
      const above = Math.round(
        node.getBoundingClientRect().top + window.scrollY,
      )
      const below =
        footer && !node.contains(footer)
          ? Math.ceil(footer.getBoundingClientRect().height)
          : 0
      setFit((previous) =>
        previous?.above === above && previous.below === below
          ? previous
          : { above, below },
      )
    }
    read()
    window.addEventListener('resize', read)
    const observer =
      typeof ResizeObserver === 'undefined'
        ? undefined
        : new ResizeObserver(read)
    // The footer stacks on phones; a banner can appear above the app bar.
    if (footer) observer?.observe(footer)
    observer?.observe(document.body)
    return () => {
      window.removeEventListener('resize', read)
      observer?.disconnect()
    }
  }, [])
  const style = fit
    ? ({
        '--above': `${fit.above}px`,
        '--below': `${fit.below}px`,
      } as React.CSSProperties)
    : undefined
  return [stage, style] as const
}

const ErrorPage = ({
  code,
  title,
  message,
  tip,
  onHome,
  onRetry,
  tone = 'contested',
  home,
}: ErrorPageProps) => {
  const [stageRef, stageStyle] = useFitViewport()
  // Set only when this page is an error boundary's fallback.
  const boundary = useContext(ErrorBoundaryContext)
  const goHome =
    onHome ?? (boundary?.didCatch ? () => boundary.resetErrorBoundary() : null)
  // Only a plain click navigates here; a new tab leaves this view as it is.
  const handleHome = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (
      !goHome ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return
    goHome()
  }

  const shownCode = code || '404'
  const notFound = shownCode === '404'
  const numeric = /^\d{3}$/.test(shownCode)
  const heading =
    title || (notFound ? 'Page not found' : 'Something went wrong')
  // The 404 heading already says it; only a caller's own message adds news.
  const body = message || null
  const path =
    notFound && typeof window !== 'undefined' ? window.location.pathname : null

  useDocumentHead(`${heading} | Kleros Curate`)
  useNoIndex(/^4\d\d$/.test(shownCode))

  let index = 0
  const next = () => ({ ['--i' as string]: index++ })

  return (
    <Stage ref={stageRef} style={stageStyle}>
      <Moment>
        {numeric ? (
          <Code style={next()}>
            <Unseen>Error </Unseen>
            {shownCode}
          </Code>
        ) : (
          <Eyebrow style={next()}>
            <StatusDot $tone={tone} aria-hidden />
            <Label $tone="text">{shownCode}</Label>
          </Eyebrow>
        )}
        <Title $display={!numeric} style={next()}>
          {heading}
        </Title>
        {body && <Message style={next()}>{body}</Message>}
        {path && path !== '/' && (
          <Path title={path} style={next()}>
            {path}
          </Path>
        )}
        {tip && <Tip style={next()}>{tip}</Tip>}
        <Action style={next()}>
          {onRetry && (
            <Button type="button" $variant="primary" onClick={onRetry}>
              Try again
            </Button>
          )}
          <ButtonLink
            to={home?.to ?? '/'}
            $variant={onRetry ? 'secondary' : 'primary'}
            onClick={home ? undefined : handleHome}
          >
            {home?.label ?? 'Go to the dashboard'}
            <CurateIcon name="chevron-down" size={15} />
          </ButtonLink>
        </Action>
      </Moment>
    </Stage>
  )
}

export default ErrorPage
