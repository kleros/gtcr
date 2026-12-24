import React, { useState } from 'react'
import styled from 'styled-components'
import { SegmentedControl, SkeletonBlock } from 'components/curate/primitives'
import { RANGE_OPTIONS, type ChartRange } from 'pages/dashboard/view'
import { formatDate } from 'utils/time'
import { formatInt, type ActivityBuckets, type BucketUnit } from './view'

/*
 * When the address was active: what it did per day, week or month, as
 * columns on one scale. Counts are separate things, so nothing is drawn
 * between them, and an empty week is a gap rather than a line that dips.
 * Challenges stand on top of the requests in the disputes' amber.
 *
 * Pointing at a column reads it; the list under the chart has every action
 * in it.
 */

const PLOT_HEIGHT = 112

const Block = styled.div`
  padding: 14px 20px 14px;
  border-top: 1px solid var(--glass-border);

  @media (max-width: 560px) {
    padding: 14px 16px;
  }
`

const Head = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
  min-height: 34px;
`

const Title = styled.h2`
  margin: 0;
  color: var(--color-text);
  font-family: var(--font-sans);
  font-size: var(--fs-small);
  line-height: var(--lh-small);
  font-weight: 500;
`

/* Beside the title; on a phone under it, so the range keeps the first line. */
const Keys = styled.span`
  display: flex;
  flex-wrap: wrap;
  flex: 1 1 auto;
  gap: 2px 18px;
  padding-left: 2px;

  @media (max-width: 720px) {
    flex-basis: 100%;
    order: 1;
    padding-left: 0;
  }
`

const Key = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: var(--color-muted);
  font-size: 13px;
  font-weight: 400;

  i {
    width: 8px;
    height: 8px;
    border-radius: 2px;
  }
`

const Plot = styled.div`
  position: relative;
  margin-top: 12px;
`

/* The scale: its top, named once, and the baseline under the columns. */
const Scale = styled.div`
  position: relative;
  display: flex;
  height: ${PLOT_HEIGHT}px;
  border-bottom: 1px solid var(--color-border-strong);

  &::before {
    content: '';
    position: absolute;
    inset: 0 0 auto;
    border-top: 1px dashed var(--glass-border);
  }
`

const Top = styled.span`
  position: absolute;
  top: 0;
  left: 0;
  z-index: 1;
  padding-right: 6px;
  background: var(--color-surface);
  color: var(--color-faint);
  font-size: 11px;
  line-height: 14px;
  font-variant-numeric: tabular-nums;
  transform: translateY(-50%);
`

/* The whole height answers the pointer, not only the column. */
const Slot = styled.span`
  position: relative;
  display: flex;
  flex: 1 1 0;
  flex-direction: column;
  justify-content: flex-end;
  align-items: center;
  gap: 2px;
  min-width: 0;

  > i {
    display: block;
    width: 62%;
    max-width: 22px;
    min-height: 2px;
    border-radius: 3px 3px 0 0;
    transition: opacity var(--motion);
  }

  > i + i {
    border-radius: 0;
  }

  &:hover::before {
    content: '';
    position: absolute;
    inset: 0;
    background: color-mix(in srgb, var(--color-text) 6%, transparent);
  }

  @media (max-width: 560px) {
    gap: 1px;

    > i {
      width: 74%;
    }
  }
`

const Axis = styled.div`
  position: relative;
  height: 16px;
  margin-top: 6px;
  color: var(--color-faint);
  font-size: 11px;
  line-height: 16px;
  white-space: nowrap;

  span {
    position: absolute;
    top: 0;
    transform: translateX(-50%);
  }

  span[data-edge='start'] {
    transform: none;
  }

  span[data-edge='end'] {
    transform: translateX(-100%);
  }

  /* "Sept 2024" five times over does not fit a phone: both ends and the
     middle do. */
  @media (max-width: 400px) {
    &[data-unit='month'] span[data-minor] {
      display: none;
    }
  }
`

/** Up to five places along the axis, evenly apart, both ends among them. */
export const axisTicks = (count: number): number[] => {
  const parts = Math.min(4, count - 1)
  if (parts < 1) return [0]
  return Array.from({ length: parts + 1 }, (_, index) =>
    Math.round((index * (count - 1)) / parts),
  )
}

const Tip = styled.div`
  position: absolute;
  bottom: calc(100% + 6px);
  z-index: 2;
  width: max-content;
  padding: 8px 12px;
  border: 1px solid var(--glass-border);
  border-radius: 10px;
  background: var(--color-surface);
  box-shadow: var(--shadow-overlay);
  color: var(--color-muted);
  font-size: 12px;
  line-height: 18px;
  font-variant-numeric: tabular-nums;
  pointer-events: none;
  transform: translateX(-50%);

  b {
    display: block;
    color: var(--color-text);
    font-weight: 500;
  }
`

const Quiet = styled.p`
  display: flex;
  align-items: center;
  justify-content: center;
  height: ${PLOT_HEIGHT + 34}px;
  margin: 0;
  color: var(--color-muted);
  font-size: var(--fs-small);
  text-align: center;
`

/** A round top for the scale: 5, then the next step of the leading digit. */
export const roundTop = (max: number): number => {
  if (max <= 5) return 5
  const power = 10 ** Math.floor(Math.log10(max))
  const step = max / power <= 2 ? power / 2 : power
  return Math.ceil(max / step) * step
}

const PER: Record<BucketUnit, string> = {
  day: 'Actions per day',
  week: 'Actions per week',
  month: 'Actions per month',
}

const SPAN: Record<ChartRange, string> = {
  '30d': 'last 30 days',
  '6m': 'last 6 months',
  '1y': 'last year',
  '3y': 'last 3 years',
}

const sum = (values: number[]) => values.reduce((all, value) => all + value, 0)
const plural = (count: number, one: string, many: string) =>
  `${formatInt(count)} ${count === 1 ? one : many}`

const REQUESTS = 'var(--color-primary)'
const CHALLENGES = 'var(--status-contested)'

export const ActivityChart = ({
  buckets,
  range,
  onRange,
}: {
  /** Undefined while the profile loads. */
  buckets?: ActivityBuckets
  range: ChartRange
  onRange: (range: ChartRange) => void
}) => {
  const [at, setAt] = useState<number>()
  if (!buckets)
    return (
      <Block aria-hidden>
        <Head>
          <SkeletonBlock $width="140px" $height="14px" />
        </Head>
        <SkeletonBlock
          $height={`${PLOT_HEIGHT + 22}px`}
          style={{ marginTop: 12 }}
        />
      </Block>
    )
  const { starts, labels, axisLabels, requests, challenges, unit } = buckets
  const count = starts.length
  const top = roundTop(
    Math.max(...requests.map((value, index) => value + challenges[index])),
  )
  const asked = sum(requests)
  const raised = sum(challenges)
  const share = (value: number) => `${(value / top) * 100}%`
  const centre = (index: number) => ((index + 0.5) / count) * 100
  const ticks = axisTicks(count)
  const read = at !== undefined && at < count ? at : undefined

  return (
    <Block>
      <Head>
        <Title>{PER[unit]}</Title>
        {/* Two kinds need a key; one is what the title says. */}
        {raised > 0 && (
          <Keys>
            <Key>
              <i style={{ background: REQUESTS }} aria-hidden />
              Submissions and removals
            </Key>
            <Key>
              <i style={{ background: CHALLENGES }} aria-hidden />
              Challenges
            </Key>
          </Keys>
        )}
        <SegmentedControl<ChartRange>
          ariaLabel="Chart range"
          size="sm"
          value={range}
          onChange={onRange}
          options={RANGE_OPTIONS}
        />
      </Head>
      {asked + raised === 0 ? (
        <Quiet role="status">
          No submission, removal or challenge in the {SPAN[range]}
        </Quiet>
      ) : (
        <Plot
          role="img"
          aria-label={`${PER[unit]} since ${formatDate(starts[0])}: ${plural(asked, 'submission or removal', 'submissions and removals')} and ${plural(raised, 'challenge', 'challenges')} in all.`}
        >
          <Top>{formatInt(top)}</Top>
          <Scale onPointerLeave={() => setAt(undefined)}>
            {starts.map((start, index) => (
              <Slot key={start} onPointerEnter={() => setAt(index)}>
                {challenges[index] > 0 && (
                  <i
                    style={{
                      height: share(challenges[index]),
                      background: CHALLENGES,
                    }}
                  />
                )}
                {requests[index] > 0 && (
                  <i
                    style={{
                      height: share(requests[index]),
                      background: REQUESTS,
                    }}
                  />
                )}
              </Slot>
            ))}
          </Scale>
          <Axis data-unit={unit}>
            {ticks.map((index, place) => (
              <span
                key={index}
                data-minor={place % 2 === 1 ? '' : undefined}
                data-edge={
                  index === 0
                    ? 'start'
                    : index === count - 1
                      ? 'end'
                      : undefined
                }
                style={{
                  left:
                    index === 0
                      ? 0
                      : index === count - 1
                        ? '100%'
                        : `${centre(index)}%`,
                }}
              >
                {axisLabels[index]}
              </span>
            ))}
          </Axis>
          {read !== undefined && (
            <Tip
              style={{
                left: `clamp(84px, ${centre(read)}%, calc(100% - 84px))`,
              }}
            >
              <b>{labels[read]}</b>
              {plural(requests[read], 'request', 'requests')}
              {raised > 0 &&
                ` · ${plural(challenges[read], 'challenge', 'challenges')}`}
            </Tip>
          )}
        </Plot>
      )}
    </Block>
  )
}

export default ActivityChart
