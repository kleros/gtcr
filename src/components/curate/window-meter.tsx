import React from 'react'
import styled from 'styled-components'
import { formatAbsolute, formatDuration, windowProgress } from 'utils/time'
import { Label } from './primitives'

/*
 * An entry page's one clock: the time left as a figure, over a bar from the
 * moment the window opened (left) to the moment it closes (right). The bar
 * fills as time passes, like any progress bar, and both ends carry their
 * own date in UTC. A deadline inside the window (the losing side's half of
 * an appeal) is a tick on the bar, named under it.
 */

const Wrap = styled.figure`
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: 0;
  min-width: 0;
`

const Reading = styled.div`
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 2px 10px;
`

const Figure = styled.span`
  color: var(--color-text);
  font-family: var(--font-figure);
  font-size: 30px;
  line-height: 34px;
  font-weight: 500;
  letter-spacing: -0.03em;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;

  small {
    margin-left: 0.04em;
    color: var(--color-muted);
    font-size: 0.62em;
    font-weight: 400;
    letter-spacing: 0;
  }
`

const Verb = styled.span`
  color: var(--color-muted);
  font-size: var(--fs-small);
  line-height: var(--lh-small);
`

const Track = styled.div<{ $tone: Tone }>`
  --tone: ${({ $tone }) => `var(--status-${$tone})`};
  position: relative;
  height: 6px;
  border-radius: var(--radius-pill);
  background: color-mix(in srgb, var(--color-text) 10%, transparent);

  /* What is left, up to the closing time at the right end: the bar empties
     toward it, as the status ring does. */
  .left {
    position: absolute;
    inset: 0 0 0 auto;
    min-width: 6px;
    border-radius: inherit;
    background: var(--tone);
    box-shadow: 0 0 14px -2px color-mix(in srgb, var(--tone) 70%, transparent);
  }

  /* Now: the lit end the time runs from. */
  .left::before {
    content: '';
    position: absolute;
    top: -2px;
    left: -3px;
    width: 10px;
    height: 10px;
    border-radius: var(--radius-pill);
    background: color-mix(in srgb, var(--tone) 55%, #fff);
    box-shadow:
      0 0 0 3px var(--color-surface),
      0 0 12px 3px color-mix(in srgb, var(--tone) 65%, transparent);
  }

  /* Cut out of the bar with a ring of the panel's own colour, so it reads
     on the filled part and on the empty one. */
  .deadline {
    position: absolute;
    top: -3px;
    bottom: -3px;
    width: 2px;
    margin-left: -1px;
    border-radius: 1px;
    background: var(--color-text);
    box-shadow: 0 0 0 2px var(--color-surface);
  }
`

const Ends = styled.figcaption`
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 8px 16px;
`

const End = styled.div<{ $side: 'left' | 'right' }>`
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  text-align: ${({ $side }) => $side};

  span {
    color: var(--color-faint);
    font-size: 12px;
    line-height: 16px;
  }

  b {
    color: var(--color-text);
    font-family: var(--font-figure);
    font-size: 13px;
    line-height: 18px;
    font-weight: 500;
    font-variant-numeric: tabular-nums;
  }
`

const Note = styled.p`
  grid-column: 1 / -1;
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  color: var(--color-muted);
  font-size: 12px;
  line-height: 16px;

  i {
    flex: 0 0 auto;
    width: 2px;
    height: 12px;
    border-radius: 1px;
    background: var(--color-text);
  }
`

/** "2d 23h", "4h 12m", "12m 05s", "45s". */
export const formatCountdown = (seconds: number): string => {
  const s = Math.max(0, Math.floor(seconds))
  if (s >= 3600) return formatDuration(s)
  const m = Math.floor(s / 60)
  const rest = s % 60
  if (m > 0) return `${m}m ${String(rest).padStart(2, '0')}s`
  return `${rest}s`
}

/** "15h 47m" with the unit letters set small, so the digits lead. */
const CountdownText = ({ text }: { text: string }) => {
  const parts = [...text.matchAll(/(\d+)([a-z]+)/gi)]
  if (parts.length === 0) return <>{text}</>
  return (
    <>
      {parts.map(([, value, unit], index) => (
        <React.Fragment key={index}>
          {index > 0 && ' '}
          {value}
          <small>{unit}</small>
        </React.Fragment>
      ))}
    </>
  )
}

const dayAndTime = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'UTC',
  hour12: false,
})

/** "21 Oct, 19:49 UTC"; the year is named only outside the current one. */
const formatShort = (timestamp: number): string => {
  const date = new Date(timestamp * 1000)
  return date.getUTCFullYear() === new Date().getUTCFullYear()
    ? `${dayAndTime.format(date)} UTC`
    : formatAbsolute(timestamp)
}

export interface WindowEnd {
  /** "Closes", "Challenger funds by" */
  label: string
  /** Unix seconds. */
  at: number
  /** Drawn as a tick on the bar instead of one of its two ends. */
  marker?: boolean
}

type Tone = 'window' | 'contested'

export const WindowMeter = ({
  title,
  start,
  end,
  deadline,
  now,
  tone = 'window',
  verb,
  passedLabel = 'Closed',
  noun = 'window',
  ends,
}: {
  /** What the bar is, e.g. "Challenge period". Names the measure. */
  title: string
  /** Unix seconds: the window opens and closes. */
  start: number
  end: number
  /** The deadline the figure counts to (defaults to `end`). */
  deadline?: number
  now: number
  tone?: Tone
  /** Beside the figure: "left to challenge". */
  verb: string
  passedLabel?: string
  /** What this stretch of time is called: "3d 12h window". */
  noun?: string
  /**
   * What the bar's ends are called. A `marker` entry is a tick on the bar at
   * its own time instead; of the rest the last names the close and, when
   * there are two, the first names the opening (default: "Opened").
   */
  ends?: WindowEnd[]
}) => {
  const target = deadline ?? end
  const passed = target <= now
  const figure = passed ? passedLabel : formatCountdown(target - now)

  const marker = ends?.find((entry) => entry.marker)
  const named = (ends ?? []).filter((entry) => !entry.marker)
  const opened: WindowEnd =
    named.length > 1 ? named[0] : { label: 'Opened', at: start }
  const closes: WindowEnd =
    named.length > 0
      ? named[named.length - 1]
      : { label: passed ? passedLabel : 'Closes', at: end }

  const label = passed
    ? `${title}: ${passedLabel}, closed ${formatAbsolute(target)}`
    : target < end
      ? `${title}: ${figure} ${verb}, by ${formatAbsolute(
          target,
        )}; the ${title.toLowerCase()} opened ${formatAbsolute(
          start,
        )} and closes ${formatAbsolute(end)}`
      : `${title}: ${figure} ${verb}; opened ${formatAbsolute(
          start,
        )}, closes ${formatAbsolute(end)}`

  return (
    <Wrap role="group" aria-label={label}>
      <Label $tone="muted" title={`${formatDuration(end - start)} ${noun}`}>
        {title}
      </Label>
      <Reading title={formatAbsolute(target)}>
        <Figure>
          <CountdownText text={figure} />
        </Figure>
        {!passed && <Verb>{verb}</Verb>}
      </Reading>
      <Track $tone={tone} aria-hidden>
        {now < end && (
          <span
            className="left"
            style={{
              width: `${(1 - windowProgress(start, end, now)) * 100}%`,
            }}
          />
        )}
        {marker && (
          <span
            className="deadline"
            style={{ left: `${windowProgress(start, end, marker.at) * 100}%` }}
          />
        )}
      </Track>
      <Ends>
        <End $side="left">
          <span>{opened.label}</span>
          <b title={formatAbsolute(opened.at)}>{formatShort(opened.at)}</b>
        </End>
        <End $side="right">
          <span>{closes.label}</span>
          <b title={formatAbsolute(closes.at)}>{formatShort(closes.at)}</b>
        </End>
        {marker && (
          <Note title={formatAbsolute(marker.at)}>
            <i aria-hidden />
            {marker.label} {formatShort(marker.at)}
          </Note>
        )}
      </Ends>
    </Wrap>
  )
}

export default WindowMeter
