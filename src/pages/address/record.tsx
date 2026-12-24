import React from 'react'
import styled from 'styled-components'
import { Link } from 'react-router-dom'
import {
  Label,
  SkeletonBlock,
  StatusDot,
  VisuallyHidden,
} from 'components/curate/primitives'
import { CuratorMedal, type MedalKind } from 'components/curate/curator-medal'
import type { AddressBadge } from './data'
import { badgeLevel, type BadgeLevel } from './levels'
import {
  RESULT_TONES,
  RESULT_WORDS,
  chainNames,
  formatInt,
  jurorTip,
  type ActionKind,
  type ActionResult,
  type JurorBadgeView,
  type KindRecord,
} from './view'

/*
 * The address's record, one column for each thing it can do: how many, what
 * came of them, and the badge they earn. A count opens the actions behind it
 * in the list below, so "7 rejected" is seven entries and not a verdict.
 *
 * The bar under a figure is its outcomes to scale. Every colour in it stands
 * beside its word and its count, so nothing is told by colour alone.
 */

const Strip = styled.ul`
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  margin: 0;
  padding: 0;
  overflow: hidden;
  list-style: none;

  @media (max-width: 1080px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  @media (max-width: 560px) {
    grid-template-columns: minmax(0, 1fr);
  }
`

/* Hairlines between cells at any number of columns: each draws its left and
   top edge one pixel outside itself, and the strip clips the outer ones. */
const Cell = styled.li`
  display: grid;
  grid-template-rows: auto auto 1fr auto;
  align-content: start;
  min-width: 0;
  padding: 16px 20px;
  box-shadow:
    -1px 0 0 0 var(--glass-border),
    0 -1px 0 0 var(--glass-border);

  @media (max-width: 560px) {
    grid-template-columns: minmax(0, 1fr) auto;
    grid-template-rows: none;
    column-gap: 16px;
    padding: 14px 16px;

    > * {
      grid-column: 1 / -1;
    }

    /* The figure and its medal share a line. */
    > [data-figure] {
      grid-column: 1;
    }

    > [data-badge] {
      grid-column: 2;
      grid-row: 1;
    }

    /* One outcome fills its bar whole, which its count already says. */
    > [data-alone] {
      display: none;
    }

    /* Nothing done: one short line, its medal small beside it. */
    &[data-none] {
      align-items: center;
      padding-block: 10px;
    }
  }
`

const Figure = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;

  @media (max-width: 560px) {
    [data-none] > & {
      flex-direction: row;
      align-items: baseline;
      gap: 10px;
    }
  }
`

const Value = styled.span<{ $none?: boolean }>`
  min-height: 36px;
  color: ${({ $none }) => ($none ? 'var(--color-faint)' : 'var(--color-text)')};
  font-family: var(--font-figure);
  font-size: 30px;
  line-height: 36px;
  font-weight: 500;
  letter-spacing: -0.03em;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;

  @media (max-width: 560px) {
    [data-none] & {
      min-height: 24px;
      font-size: 18px;
      line-height: 24px;
    }
  }
`

const Bar = styled.span`
  display: flex;
  gap: 2px;
  height: 6px;
  margin: 10px 0 9px;

  > i {
    min-width: 4px;
    border-radius: 2px;
  }

  > i:first-child {
    border-start-start-radius: 3px;
    border-end-start-radius: 3px;
  }

  > i:last-child {
    border-start-end-radius: 3px;
    border-end-end-radius: 3px;
  }
`

const Parts = styled.span`
  display: flex;
  flex-wrap: wrap;
  align-content: flex-start;
  gap: 0 14px;
  min-width: 0;
  color: var(--color-muted);
  font-size: 13px;
  line-height: 24px;
  font-variant-numeric: tabular-nums;
`

/* What the juror column says in words: nothing in it opens a list. */
const Said = styled.span`
  margin-top: 6px;
  color: var(--color-muted);
  font-size: 13px;
  line-height: 20px;
  font-variant-numeric: tabular-nums;

  /* Where the others show no bar, their words come right under the figure. */
  @media (max-width: 560px) {
    margin-top: 2px;
  }
`

const Part = styled(Link)`
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: var(--color-muted);
  text-decoration: none;
  white-space: nowrap;

  b {
    color: var(--color-text);
    font-weight: 500;
  }

  > span:last-child {
    text-decoration: underline;
    text-decoration-color: transparent;
    text-underline-offset: 3px;
    transition: text-decoration-color var(--motion);
  }

  &:hover > span:last-child {
    text-decoration-color: var(--color-border-strong);
  }

  &:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 2px;
    border-radius: 4px;
  }
`

const BadgeLine = styled.span`
  display: grid;
  grid-template-columns: 36px minmax(0, 1fr);
  align-items: center;
  gap: 12px;
  grid-row: 4;
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px solid var(--glass-border);
  color: var(--color-muted);
  font-size: 12px;
  line-height: 17px;
  font-variant-numeric: tabular-nums;

  b {
    display: block;
    color: var(--color-text);
    font-size: 13px;
    line-height: 18px;
    font-weight: 500;
  }

  &[data-none] b {
    color: var(--color-muted);
  }

  /* On a phone the medal stands by the figure, and what it is called and
     what the next level asks for is one line under the outcomes. */
  @media (max-width: 560px) {
    display: contents;

    > :first-child {
      grid-column: 2;
      grid-row: 1;
    }

    > span:last-child {
      grid-column: 1 / -1;
      margin-top: 8px;
    }

    b {
      display: inline;
      font-size: 12px;
      line-height: 17px;
    }

    b::after {
      content: ' · ';
      font-weight: 400;
    }

    [data-none] > & > span:last-child {
      position: absolute;
      width: 1px;
      height: 1px;
      margin: 0;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
  }
`

const HEADS: Record<ActionKind, string> = {
  submission: 'Entries submitted',
  removal: 'Removals requested',
  challenge: 'Challenges',
}

const plural = (count: number, one: string, many: string) =>
  `${formatInt(count)} ${count === 1 ? one : many}`

/** What the next level asks for: "Level 7 at 2,500 submissions". */
export const nextLevel = (
  level: BadgeLevel,
  one: string,
  many: string,
): string =>
  level.next === undefined
    ? `Top level, from ${plural(level.count, one, many)}`
    : `Level ${level.level + 1} at ${plural(level.next, one, many)}`

const Badge = ({
  kind,
  name,
  level,
  one,
  many,
}: {
  kind: MedalKind
  name: string
  level: BadgeLevel
  one: string
  many: string
}) => (
  <BadgeLine data-badge data-none={level.level === 0 ? '' : undefined}>
    <CuratorMedal
      kind={kind}
      earned={level.level > 0}
      level={level.level}
      progress={level.share}
      size={36}
    />
    <span>
      <b>
        {name}
        {level.level > 0 && ` · level ${level.level}`}
      </b>
      {nextLevel(level, one, many)}
    </span>
  </BadgeLine>
)

/** A figure, "1,087+" when some of it could not be read. */
const Total = ({ value, lower }: { value: number; lower?: boolean }) => (
  <Value $none={value === 0 && !lower}>
    {formatInt(value)}
    {lower && (
      <>
        <span aria-hidden>+</span>
        <VisuallyHidden> or more</VisuallyHidden>
      </>
    )}
  </Value>
)

const Waiting = ({ label }: { label: string }) => (
  <Cell>
    <Figure data-figure>
      <Label $tone="faint">{label}</Label>
      <Value>
        <SkeletonBlock $width="96px" $height="26px" aria-hidden />
      </Value>
    </Figure>
    <SkeletonBlock
      $height="6px"
      aria-hidden
      style={{ margin: '10px 0 9px', borderRadius: 3 }}
    />
    <Parts aria-hidden>
      <SkeletonBlock $width="60%" $height="12px" style={{ margin: '6px 0' }} />
    </Parts>
    <BadgeLine data-badge aria-hidden>
      <SkeletonBlock
        $width="36px"
        $height="36px"
        style={{ borderRadius: 999 }}
      />
      <span>
        <SkeletonBlock $width="70%" $height="12px" />
      </span>
    </BadgeLine>
  </Cell>
)

export const RecordStrip = ({
  loading,
  records,
  lower,
  badges,
  juror,
  hrefOf,
  onOpen,
}: {
  loading: boolean
  /** The three things an address can do, in the order of the columns. */
  records: KindRecord[]
  /** Some actions could not be read: every figure is a lower bound. */
  lower: boolean
  badges?: AddressBadge[]
  juror: JurorBadgeView
  /** Where a count leads: the list below, narrowed to what it counts. */
  hrefOf: (kind: ActionKind, result: ActionResult) => string
  /** Brings the list into view once a count was followed. */
  onOpen: () => void
}) => {
  const badgeOf: Record<ActionKind, AddressBadge['id']> = {
    submission: 'librarian',
    removal: 'maintainer',
    challenge: 'sheriff',
  }
  if (loading)
    return (
      <Strip aria-hidden>
        <Waiting label={HEADS.submission} />
        <Waiting label={HEADS.removal} />
        <Waiting label={HEADS.challenge} />
        <Waiting label="Juror seats" />
      </Strip>
    )
  return (
    <Strip aria-label="Record">
      {records.map(({ kind, total, parts }) => {
        const badge = badges?.find((one) => one.id === badgeOf[kind])
        return (
          <Cell key={kind} data-none={total === 0 && !lower ? '' : undefined}>
            <Figure data-figure>
              <Label $tone="faint">{HEADS[kind]}</Label>
              <Total value={total} lower={lower} />
            </Figure>
            {total > 0 && (
              <Bar aria-hidden data-alone={parts.length === 1 ? '' : undefined}>
                {parts.map((part) => (
                  <i
                    key={part.result}
                    style={{
                      flex: `${part.count} 1 0`,
                      background: `var(--status-${RESULT_TONES[part.result]})`,
                    }}
                  />
                ))}
              </Bar>
            )}
            {total > 0 && (
              <Parts>
                {parts.map((part) => (
                  <Part
                    key={part.result}
                    to={{ search: hrefOf(kind, part.result) }}
                    preventScrollReset
                    onClick={onOpen}
                  >
                    <StatusDot $tone={RESULT_TONES[part.result]} aria-hidden />
                    <span>
                      <b>{formatInt(part.count)}</b>{' '}
                      {RESULT_WORDS[kind][part.result]}
                    </span>
                  </Part>
                ))}
              </Parts>
            )}
            {badge && (
              <Badge
                kind={badge.id}
                name={badge.label}
                level={badge}
                one={badge.one}
                many={badge.unit}
              />
            )}
          </Cell>
        )
      })}
      <JurorCell juror={juror} />
    </Strip>
  )
}

/**
 * The seats the address held as a juror in disputes over Curate lists. Only
 * what was read is shown: a chain that did not answer makes the seats a lower
 * bound and is named, votes that could not be read are said so, and nothing
 * read at all is "not available", never 0.
 */
const JurorCell = ({ juror }: { juror: JurorBadgeView }) => {
  if (juror.state === 'loading') return <Waiting label="Juror seats" />
  const ready = juror.state === 'ready'
  const lower = juror.unread.length > 0 || juror.capped.length > 0
  const said = ready
    ? [
        juror.cases > 0 && `in ${plural(juror.cases, 'dispute', 'disputes')}`,
        juror.seats > 0 &&
          (juror.votes === undefined
            ? `votes on ${chainNames(juror.votesUnread)} could not be read`
            : `${formatInt(juror.votes)} voted`),
        juror.voting > 0 && `${formatInt(juror.voting)} still voting`,
        juror.unread.length > 0 &&
          `${chainNames(juror.unread)} could not be read`,
      ].filter((part): part is string => Boolean(part))
    : ['The court’s index did not answer']
  return (
    <Cell data-none={ready && juror.seats === 0 && !lower ? '' : undefined}>
      <Figure data-figure>
        <Label $tone="faint" title={ready ? jurorTip(juror) : undefined}>
          Juror seats
        </Label>
        {ready ? (
          <Total value={juror.seats} lower={lower} />
        ) : (
          <Value $none>—</Value>
        )}
      </Figure>
      {said.length > 0 && <Said>{said.join(' · ')}</Said>}
      {ready && (
        <Badge
          kind="juror"
          name="Juror"
          level={badgeLevel('juror', juror.seats)}
          one="seat"
          many="seats"
        />
      )}
    </Cell>
  )
}

export default RecordStrip
