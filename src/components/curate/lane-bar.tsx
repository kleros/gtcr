import React from 'react'
import styled, { keyframes } from 'styled-components'

/*
 * LaneBar: the one bar the app draws, so a share reads the same everywhere:
 * the launch page's Open to challenge lane (pages/launch-list/
 * deposit-fate.tsx), where a Standard bar stops part of the way across and a
 * Stake bar runs the full width; the jury's vote tally (dispute-jury.tsx),
 * where each side's votes are a run of their own; each side's appeal funding
 * (appeal-funding-band.tsx), the fee still to raise as a dashed run; a
 * curator's activity against the busiest one's (pages/dashboard).
 *
 * It draws once, left to right, at a constant speed per full width, so a
 * short bar finishes sooner than a long one and two bars on a page stay in
 * step. One edge reveals every run at once: a mask with round ends slides in
 * from the left while the runs inside it slide back by the same distance, so
 * the runs hold still and the mask's round right end is the leading cap.
 * Transforms alone keep both on the compositor's one clock, where a
 * clip-path would stall with the page.
 *
 * Nothing paints until `armed` is true. With reduced motion the bar appears
 * in its final state once armed; in print it is always in its final state.
 * The drawing is hidden from assistive technology: the caller says in words
 * what it shows.
 */

/** The bar's thickness in px. */
export const LANE_BAR = 8

/** ms the sweep takes across the full available width, by default. */
export const LANE_SPEED = 1500

/** px between two runs. */
export const LANE_GAP = 4

const CAP = LANE_BAR / 2

const finite = (value: number, fallback: number) =>
  Number.isFinite(value) ? value : fallback

const shareOf = (extent: number) => Math.min(1, Math.max(0, finite(extent, 1)))

/**
 * ms a bar covering `extent` of the available width takes to draw at `speed`:
 * the sweep's own duration, never below 1ms. A caller that starts something
 * when a bar has drawn, such as the launch page's second lane, takes the time
 * from here rather than working it out again, so the two cannot drift apart.
 */
export const laneDuration = (extent = 1, speed = LANE_SPEED): number =>
  Math.max(
    1,
    Math.round(Math.max(0, finite(speed, LANE_SPEED)) * shareOf(extent)),
  )

export type LaneRun = {
  /** Stable identity among the runs, such as a ruling choice. */
  key: string | number
  /** The run's share of the bar, in any unit: only the ratios matter. */
  weight: number
  /** A CSS colour, normally a token: var(--status-window), var(--viz-1). */
  hue: string
  /**
   * A stretch that comes only if someone acts, such as the part of a side's
   * appeal fee still to be raised: a dashed capsule (a soft fill of the hue
   * inside a 1.25px dashed outline of it), never cut into units.
   */
  dashed?: boolean
}

export type LaneBarProps = {
  /**
   * The runs, laid out left to right in this order. A run whose weight is
   * not above zero is left out; any other keeps at least the bar's own
   * thickness, so the smallest share still shows as a round dot.
   * Defaults to one run in var(--status-window).
   */
  runs?: LaneRun[]
  /** The share of the available width the whole bar covers, 0 to 1. */
  extent?: number
  /** Nothing paints until this is true; the sweep starts when it turns true. */
  armed: boolean
  /** ms between arming and the start of the sweep. */
  delay?: number
  /**
   * ms the sweep would take across the full available width; a bar covering
   * part of it takes that share of the time (see laneDuration). Defaults to
   * LANE_SPEED.
   */
  speed?: number
  className?: string
}

/*
 * A run is one solid stretch in its hue; where the runs are small whole
 * counts (a jury's votes) each unit is its own pill, so a tally is counted
 * at a glance.
 */
/** Whole counts small enough to draw one pill per unit (a jury's seats). */
const UNIT_LIMIT = 60

const WINDOW: LaneRun[] = [
  { key: 'window', weight: 1, hue: 'var(--status-window)' },
]

const reveal = keyframes`
  from { transform: translateX(-100%); }
  to { transform: translateX(0); }
`

const counter = keyframes`
  from { transform: translateX(100%); }
  to { transform: translateX(0); }
`

/*
 * The window the runs show through: the bar's own box, round at both ends,
 * clipping what it holds. It slides in from one bar's length to the left of
 * its place while the runs inside it slide back by as much, so its round
 * right end is the one edge moving across every run, gaps included. Its left
 * end stays out beyond the bar until the sweep is over, and then it lies
 * exactly on the first run's own cap. Before arming nothing in it paints.
 */
const Mask = styled.span`
  position: relative;
  display: block;
  height: 100%;
  overflow: hidden;
  border-radius: ${CAP}px;
  visibility: hidden;
`

const Runs = styled.span`
  display: flex;
  gap: ${LANE_GAP}px;
  height: 100%;
`

const Run = styled.span`
  display: flex;
  gap: 3px;
  flex: 1 1 0;
  min-width: ${LANE_BAR}px;
  height: 100%;
  border-radius: var(--radius-pill);
  background: var(--hue);

  &[data-empty],
  &[data-units] {
    background: none;
  }

  /* Still to come, only if someone acts: the launch page's removal band
     (deposit-fate.tsx), drawn inside the run's own box so the mask that
     reveals the bar never clips its outline. */
  &[data-dashed] {
    box-sizing: border-box;
    border: 1.25px dashed var(--hue);
    background: color-mix(in srgb, var(--hue) 10%, transparent);
  }
`

/* One unit of a run (small whole counts): a pill. */
const Unit = styled.i`
  flex: 1 1 0;
  min-width: 3px;
  height: 100%;
  border-radius: 3px;
  background: var(--hue);
`

const Root = styled.span`
  position: relative;
  display: block;
  height: ${LANE_BAR}px;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;

  /* Armed is the final state; the sweep below is added only for motion. */
  &[data-armed] ${Mask} {
    visibility: visible;
  }

  /*
   * The two share a timing function, a duration and a delay, and start in
   * the same frame, so they cancel out at every instant.
   */
  @media (prefers-reduced-motion: no-preference) {
    &[data-armed] ${Mask} {
      animation: ${reveal} var(--t) linear var(--d) both;
    }

    &[data-armed] ${Runs} {
      animation: ${counter} var(--t) linear var(--d) both;
    }
  }

  @media print {
    ${Mask}, &[data-armed] ${Mask} {
      visibility: visible;
      animation: none;
    }

    ${Runs}, &[data-armed] ${Runs} {
      animation: none;
    }
  }

  /* Forced colours would turn the runs into the page colour: keep them ink.
     A run drawn transparent (an empty stretch of lane, such as the jury's
     seats with no vote) stays empty, so it never reads as a side's ink. */
  @media (forced-colors: active) {
    ${Run} {
      forced-color-adjust: none;
      background: CanvasText;
    }

    ${Run}[data-empty] {
      background: transparent;
    }

    /* A dashed stretch keeps its outline and no fill, so what is still to
       come never reads as ink. */
    ${Run}[data-dashed] {
      border-color: CanvasText;
      background: transparent;
    }
  }
`

export const LaneBar = ({
  runs = WINDOW,
  extent = 1,
  armed,
  delay = 0,
  speed = LANE_SPEED,
  className,
}: LaneBarProps) => {
  const shown = runs.filter(
    (run) => Number.isFinite(run.weight) && run.weight > 0,
  )
  // Grow factors relative to the largest run: the ratios are the weights',
  // and they sum to at least 1, so the runs always fill the bar.
  const largest = Math.max(0, ...shown.map((run) => run.weight))
  // Wide enough for every run to keep its dot and the gaps between them.
  const floor = Math.max(
    LANE_BAR,
    shown.length * LANE_BAR + Math.max(0, shown.length - 1) * LANE_GAP,
  )
  // One pill per unit where the runs are small whole counts (a jury's
  // votes); a bar that is one span of time is one stretch.
  const total = shown.reduce((sum, run) => sum + run.weight, 0)
  const units =
    shown.every((run) => Number.isInteger(run.weight)) &&
    total >= 2 &&
    total <= UNIT_LIMIT
  const style = {
    width: `${shareOf(extent) * 100}%`,
    minWidth: `${floor}px`,
    '--d': `${Math.max(0, Math.round(finite(delay, 0)))}ms`,
    '--t': `${laneDuration(extent, speed)}ms`,
  } as React.CSSProperties

  return (
    <Root
      aria-hidden
      className={className}
      data-armed={armed ? '' : undefined}
      style={style}
    >
      <Mask>
        <Runs>
          {shown.map((run) => {
            const empty = run.hue === 'transparent'
            const dashed = !empty && !!run.dashed
            const drawUnits = units && !empty && !dashed
            return (
              <Run
                key={run.key}
                data-empty={empty ? '' : undefined}
                data-dashed={dashed ? '' : undefined}
                data-units={drawUnits ? '' : undefined}
                style={
                  {
                    flexGrow: run.weight / largest,
                    '--hue': run.hue,
                  } as React.CSSProperties
                }
              >
                {drawUnits &&
                  Array.from({ length: run.weight }, (_, index) => (
                    <Unit key={index} />
                  ))}
              </Run>
            )
          })}
        </Runs>
      </Mask>
    </Root>
  )
}

export default LaneBar
