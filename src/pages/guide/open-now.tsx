import React, { useMemo, useRef } from 'react'
import styled from 'styled-components'
import { useQuery, type QueryFunctionContext } from '@tanstack/react-query'
import useNow from 'hooks/use-now'
import {
  ButtonLink,
  Label,
  Small,
  StatusDot,
  Surface,
  NumberSkeleton,
} from 'components/curate/primitives'
import { AnimatedNumber } from 'components/curate/motion/animated-number'
import {
  MAINNET_CHAIN_IDS,
  chainInfo,
  scopedFigures,
} from 'pages/dashboard/view'
import { DASHBOARD_QUERY_KEY, DASHBOARD_STALE_MS } from 'pages/dashboard/query'
import { useSavedLoadsReady } from 'pages/dashboard/saved-load'
import type { DashboardData } from 'pages/dashboard/types'
import { useInView } from './hooks'

/*
 * The one live figure in the guide: how many requests can be challenged
 * right now, the dashboard's own count, and the way to them. It reads the
 * dashboard's query (same key, so a visit to either page fills the other)
 * and only once the strip scrolls into view. The count is Standard requests
 * nobody has challenged whose challenge period is still running,
 * on every mainnet ("All chains"). If any chain or any challenge period
 * failed to load, it shows no number rather than a partial one.
 */

// React Query's context goes along: a refresh that missed some chain's
// lists must not replace a complete load in the cache the dashboard shares.
const loadDashboard = (context: QueryFunctionContext): Promise<DashboardData> =>
  import('pages/dashboard/data').then((module) =>
    module.fetchDashboardData(context),
  )

const integer = new Intl.NumberFormat('en-US')

const SCOPE = new Intl.ListFormat('en', {
  style: 'long',
  type: 'conjunction',
}).format(
  MAINNET_CHAIN_IDS.map((chainId) => chainInfo(chainId)?.name ?? `${chainId}`),
)

const Strip = styled(Surface)`
  display: grid;
  grid-template-columns: minmax(3.2ch, auto) minmax(0, 1fr) auto;
  align-items: center;
  gap: 12px 28px;
  max-width: 900px;
  padding: 20px 24px;

  @media (max-width: 720px) {
    grid-template-columns: minmax(2.4ch, auto) minmax(0, 1fr);
    gap: 14px 18px;
    padding: 18px 16px;

    > a {
      grid-column: 1 / -1;
      justify-self: start;
    }
  }
`

const Count = styled.span`
  color: var(--color-text);
  font-family: var(--font-figure);
  font-size: 48px;
  line-height: 1;
  font-weight: 500;
  letter-spacing: -0.035em;
  font-variant-numeric: tabular-nums;

  @media (max-width: 720px) {
    font-size: 40px;
  }
`

const Words = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
`

const Head = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 10px;
`

export const OpenNow = () => {
  const ref = useRef<HTMLDivElement>(null)
  const seen = useInView(ref, 0.2)
  const now = useNow(30_000)
  const savedReady = useSavedLoadsReady()
  const query = useQuery({
    queryKey: DASHBOARD_QUERY_KEY,
    queryFn: loadDashboard,
    staleTime: DASHBOARD_STALE_MS,
    enabled: seen && savedReady,
  })
  const data = query.data

  const figure = useMemo(() => {
    if (!data) return undefined
    const partial = data.failedChains.some((chainId) =>
      MAINNET_CHAIN_IDS.includes(chainId),
    )
    const figures = scopedFigures(data, MAINNET_CHAIN_IDS, now)
    if (partial || !figures.windowsKnown) return null
    return { count: figures.inWindow, capped: figures.unchallengedCapped }
  }, [data, now])

  const loading = figure === undefined && !query.isError
  const unavailable = figure === null || (figure === undefined && query.isError)

  return (
    <Strip
      ref={ref}
      $padding="none"
      role="group"
      aria-labelledby="open-now-label"
      aria-busy={loading}
    >
      <Count>
        {figure ? (
          <AnimatedNumber
            value={figure.count}
            format={(value) =>
              `${integer.format(Math.round(value))}${figure.capped ? '+' : ''}`
            }
          />
        ) : loading ? (
          <NumberSkeleton />
        ) : (
          <span aria-hidden>—</span>
        )}
      </Count>
      <Words>
        <Head>
          <StatusDot $tone="window" aria-hidden />
          <Label $tone="text" id="open-now-label">
            Open to challenge now
          </Label>
        </Head>
        <Small $muted>
          {unavailable
            ? 'The count did not load; the review page lists them.'
            : 'Requests nobody has challenged, still in their challenge period.'}
        </Small>
        <Small $faint>Standard · {SCOPE}</Small>
      </Words>
      <ButtonLink to="/review" $variant="secondary" $size="sm">
        Review them
      </ButtonLink>
    </Strip>
  )
}

export default OpenNow
