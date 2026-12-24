import React, { useEffect, useMemo, useState } from 'react'
import styled from 'styled-components'
import { Link } from 'react-router-dom'
import { EntryChecks } from 'components/curate/entry-checks'
import { EntryPicture, RowTag } from 'components/curate/entry-line'
import EvidenceText from 'components/curate/evidence-text'
import EvidenceFileLink from 'components/evidence-file-link'
import { CurateIcon } from 'components/curate/icons'
import { HeroFacts } from 'components/curate/item-hero-facts'
import { ImagePlate, entryMedia } from 'components/curate/item-media-band'
import {
  EntryFields,
  FieldList,
  FieldRow,
} from 'components/curate/item-standard-fields'
import { formatAmount } from 'components/curate/item-standard-format'
import { Notice } from 'components/curate/item-standard-notice'
import { formatCountdown } from 'components/curate/window-meter'
import {
  Button,
  ButtonLink,
  IconButton,
  SkeletonBlock,
  Surface,
  VisuallyHidden,
} from 'components/curate/primitives'
import ListingCriteriaLink from 'components/listing-criteria-link'
import { getNativeCurrency } from 'config/chains'
import { isKlerosArbitrator } from 'config/tcr-addresses'
import useNow from 'hooks/use-now'
import useTcrMetaEvidence from 'hooks/use-tcr-meta-evidence'
import { formatCoin } from 'pages/dashboard/board-rows'
import { isLogoLabel } from 'utils/entry-name'
import { formatAbsolute } from 'utils/time'
import { useChallengeDeposit } from './challenge-deposit'
import { KeyHint } from './shortcuts'
import type { ReviewRow } from './view'

/*
 * One open request, whole: what names it, how long a challenge can reach it
 * and what one costs and wins, every field as it was submitted, and what a
 * machine can check about them. The bar under it holds the two answers. It
 * reads top to bottom in one column: a reviewer compares each field with
 * the policy, and nothing beside them pulls the eye away.
 */

const Pane = styled(Surface)`
  display: flex;
  flex-direction: column;
  min-width: 0;
  /* As tall as the screen, so the bar's buttons stay where the hand is
     from one entry to the next. */
  min-height: calc(100vh - var(--app-bar-height) - 32px);
  min-height: calc(100dvh - var(--app-bar-height) - 32px);
  scroll-margin-top: calc(var(--app-bar-height) + 16px);
`

const Bar = styled.div`
  display: flex;
  align-items: center;
  gap: 4px;
  min-height: 52px;
  padding: 8px 12px 8px 14px;
  border-bottom: 1px solid var(--glass-border);
  color: var(--color-muted);
  font-size: 13px;
  line-height: 18px;
  font-variant-numeric: tabular-nums;

  > [data-place] {
    margin: 0 auto 0 8px;
    white-space: nowrap;
  }

  /* The smallest phones: the arrow alone leads to the entry's page. */
  @media (max-width: 380px) {
    gap: 0;
    padding: 8px 6px 8px 12px;

    > a > span {
      display: none;
    }
  }
`

const Turned = styled(CurateIcon)`
  &[data-up],
  &[data-back] {
    transform: rotate(180deg);
  }
`

/* The way back to the queue where the entry stands in its place. */
const Back = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 36px;
  margin-right: 4px;
  padding: 0 14px 0 10px;
  border: 1px solid var(--glass-border);
  border-radius: var(--radius-pill);
  background: none;
  color: var(--color-text);
  font-family: inherit;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
`

const Quiet = styled(ButtonLink)`
  && {
    color: var(--color-muted);
  }

  &&:hover {
    color: var(--color-text);
  }
`

const Body = styled.div`
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: 20px;
  padding: 24px 28px 28px;

  @media (max-width: 720px) {
    gap: 16px;
    padding: 18px 16px 24px;
  }
`

const Intro = styled.header`
  display: grid;
  grid-template-columns: 48px minmax(0, 1fr);
  gap: 14px;
  align-items: start;
`

const Name = styled.h2`
  margin: 0;
  color: var(--color-text);
  font-family: var(--font-display);
  font-size: clamp(20px, 0.6vw + 15px, 26px);
  line-height: 1.2;
  font-weight: 500;
  letter-spacing: -0.025em;
  overflow-wrap: anywhere;
  text-wrap: balance;

  &[data-mono] {
    font-family: var(--font-mono);
    font-size: 17px;
    line-height: 26px;
    letter-spacing: 0;
  }

  > span {
    display: inline-block;
    margin-left: 10px;
    vertical-align: 0.25em;
    letter-spacing: 0;
  }

  &:focus {
    outline: none;
  }
`

const Under = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0 12px;
  margin-top: 2px;
  color: var(--color-muted);
  font-size: var(--fs-small);
  line-height: 24px;

  > a {
    color: var(--color-text);
    text-decoration: none;
  }

  > a:hover {
    color: var(--color-primary);
    text-decoration: underline;
    text-underline-offset: 3px;
  }
`

/* The four figures a challenge turns on, in one strip. */
const Facts = styled.dl`
  display: grid;
  grid-template-columns: repeat(4, minmax(0, auto));
  margin: 0;
  border: 1px solid var(--glass-border);
  border-radius: var(--radius);

  > div {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
    padding: 12px 16px;
    border-left: 1px solid var(--glass-border);
  }

  > div:first-child {
    border-left: 0;
  }

  dt {
    color: var(--color-muted);
    font-size: 12px;
    line-height: 16px;
  }

  dd {
    margin: 0;
    color: var(--color-text);
    font-size: 16px;
    line-height: 24px;
    font-weight: 500;
    font-variant-numeric: tabular-nums;
  }

  dd + dd {
    color: var(--color-muted);
    font-size: 12px;
    line-height: 16px;
    font-weight: 400;
  }

  a {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--color-primary);
    text-decoration: none;
  }

  a:hover {
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  @media (max-width: 1240px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));

    > div:nth-child(odd) {
      border-left: 0;
    }

    > div:nth-child(n + 3) {
      border-top: 1px solid var(--glass-border);
    }
  }

  @media (max-width: 480px) {
    > div {
      padding: 10px 12px;
    }
  }
`

const Part = styled.section`
  display: flex;
  flex-direction: column;
  min-width: 0;

  & + & {
    padding-top: 20px;
    border-top: 1px solid var(--glass-border);
  }
`

const Heading = styled.h3`
  margin: 0 0 3px;
  color: var(--color-text);
  font-family: var(--font-sans);
  font-size: var(--fs-body);
  line-height: 22px;
  font-weight: 500;
`

const Plates = styled.div`
  display: grid;
  gap: 14px;
`

const Reason = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;

  p {
    margin: 0;
    overflow-wrap: anywhere;
    white-space: pre-line;
  }

  /* The file's icon stands under the text's first letter. */
  > button:last-child:not([aria-expanded]) {
    margin: 4px 0 0 -13px;
  }
`

const Note = styled.p`
  margin: 0;
  color: var(--color-muted);
  font-size: var(--fs-small);
  line-height: var(--lh-small);
`

/* The two answers, always in the same place while an entry is read. */
const Answers = styled.div`
  position: sticky;
  bottom: 0;
  z-index: 5;
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 68px;
  padding: 12px 16px 12px 28px;
  border-top: 1px solid var(--glass-border);
  border-radius: 0 0 var(--radius-lg) var(--radius-lg);
  background: var(--color-surface);

  > p {
    flex: 1 1 auto;
    min-width: 0;
    margin: 0;
    color: var(--color-muted);
    font-size: 13px;
    line-height: 18px;
  }

  > :is(a, button) {
    flex: 0 0 auto;
  }

  @media (max-width: 1000px) {
    padding: 10px 16px calc(10px + env(safe-area-inset-bottom));

    > :is(a, button) {
      flex: 1 1 0;
    }

    > p[data-hint] {
      display: none;
    }
  }

  @media (max-width: 380px) {
    gap: 8px;
    padding-right: 12px;
    padding-left: 12px;

    > :is(a, button) {
      flex: 1 1 auto;
      padding: 0 12px;
    }
  }
`

const Checked = styled(Button)`
  &[aria-pressed='true'] svg {
    color: var(--status-registered);
  }
`

/** True once `key` has stood still for a moment: what costs a read waits. */
const useSettled = (key: string, delay = 250) => {
  const [settled, setSettled] = useState<string>()
  useEffect(() => {
    const timer = setTimeout(() => setSettled(key), delay)
    return () => clearTimeout(timer)
  }, [key, delay])
  return settled === key
}

const ClosesIn = ({ end }: { end?: number }) => {
  // By the second only in the last hour, when seconds matter.
  const [close, setClose] = useState(false)
  const now = useNow(close ? 1_000 : 30_000)
  const left = end === undefined ? undefined : end - now
  useEffect(() => setClose(left !== undefined && left < 3_600), [left])
  return (
    <div>
      <dt>Closes in</dt>
      {left === undefined ? (
        <>
          <dd>—</dd>
          <dd>The challenge period did not load</dd>
        </>
      ) : left < 0 ? (
        <>
          <dd>Closed</dd>
          <dd>{formatAbsolute(end!)}</dd>
        </>
      ) : (
        <>
          <dd>{formatCountdown(left)}</dd>
          <dd>{formatAbsolute(end!)}</dd>
        </>
      )}
    </div>
  )
}

const Checks = ({ row }: { row: ReviewRow }) => {
  const { entry } = row
  // Stepping through a queue passes entries nobody stops at: only one that
  // is looked at reads the chain and the indexer.
  if (!useSettled(row.key))
    return (
      <FieldList aria-hidden>
        {['Contract', 'Same address', 'Submitter'].map((label) => (
          <FieldRow key={label}>
            <dt>{label}</dt>
            <dd>
              <SkeletonBlock $height="14px" $width="min(220px, 80%)" />
            </dd>
          </FieldRow>
        ))}
      </FieldList>
    )
  return (
    <EntryChecks
      key={row.key}
      fields={entry.fields}
      chainId={entry.chainId}
      registry={entry.registry}
      itemID={entry.itemID}
      requester={entry.requester}
      requesterName={entry.removal ? 'requester' : 'submitter'}
    />
  )
}

export const Detail = ({
  row,
  title,
  logo,
  index,
  total,
  gone,
  checked,
  own,
  onPrevious,
  onNext,
  onCheck,
  onBack,
  keyHints,
  onShortcuts,
  nameRef,
}: {
  row: ReviewRow
  /** The list's name. */
  title: string
  logo?: string
  /** Its place in the queue, or -1 when the queue no longer holds it. */
  index: number
  total: number
  /** Challenged or executed since it was opened. */
  gone: boolean
  checked: boolean
  own: boolean
  onPrevious?: () => void
  onNext?: () => void
  onCheck: () => void
  /** Back to the queue, where the entry stands in its place. */
  onBack?: () => void
  keyHints: boolean
  onShortcuts?: () => void
  nameRef?: React.RefObject<HTMLHeadingElement>
}) => {
  const { entry, end } = row
  const now = useNow(30_000)
  const closed = gone || (end !== undefined && end < now)
  const listHref = `/tcr/${entry.chainId}/${entry.registry}`
  const coin = getNativeCurrency(entry.chainId).symbol
  const name = entry.line?.name
  const { deposit, failed, retry } = useChallengeDeposit(entry)
  const policy = useTcrMetaEvidence(entry.registry, entry.chainId)

  // A logo stands with the fields at its own size; any other picture is
  // something to look at (a screenshot, a proof), so it gets the width.
  const { rows, plates } = useMemo(() => {
    const { images } = entryMedia(entry.fields)
    const plates = images.filter(({ field }) => !isLogoLabel(field.label))
    const drawn = new Set(plates.map(({ field }) => field))
    return { rows: entry.fields.filter((field) => !drawn.has(field)), plates }
  }, [entry.fields])

  const bounty =
    entry.deposit !== '0' && formatCoin(entry.deposit, entry.chainId)

  return (
    <Pane as="article" $padding="none" aria-label="Open request">
      <Bar>
        {onBack && (
          <Back type="button" onClick={onBack}>
            <Turned name="arrow" size={16} data-back="" />
            All
            <VisuallyHidden> requests</VisuallyHidden>
          </Back>
        )}
        <IconButton
          type="button"
          aria-label="Previous entry"
          title={keyHints ? 'Previous (K)' : 'Previous'}
          disabled={!onPrevious}
          onClick={onPrevious}
        >
          <Turned name="chevron-down" size={18} data-up="" />
        </IconButton>
        <IconButton
          type="button"
          aria-label="Next entry"
          title={keyHints ? 'Next (J)' : 'Next'}
          disabled={!onNext}
          onClick={onNext}
        >
          <Turned name="chevron-down" size={18} />
        </IconButton>
        <span data-place="">
          {index >= 0 ? `${index + 1} of ${total}` : `Not among these ${total}`}
        </span>
        {onShortcuts && (
          <Button
            type="button"
            $variant="ghost"
            $size="sm"
            onClick={onShortcuts}
          >
            Shortcuts
          </Button>
        )}
        <Quiet
          to={entry.href}
          $variant="ghost"
          $size="sm"
          aria-label="Entry page"
        >
          <span>Entry page</span>
          <CurateIcon name="arrow" size={13} />
        </Quiet>
      </Bar>

      <Body>
        <Intro>
          <EntryPicture
            entry={entry.line}
            logo={logo}
            seed={entry.registry}
            size={48}
          />
          <div style={{ minWidth: 0 }}>
            <Name
              ref={nameRef}
              tabIndex={-1}
              data-mono={name?.address && !name.list ? '' : undefined}
            >
              {name ? (name.list ?? name.value ?? name.text) : 'Unnamed entry'}
              {entry.removal && <RowTag>Removal request</RowTag>}
              {own && <RowTag data-tone="primary">Yours</RowTag>}
            </Name>
            <Under>
              <Link to={listHref}>{title}</Link>
              <HeroFacts
                when={{
                  label: entry.removal ? 'Removal requested' : 'Submitted',
                  at: entry.submittedAt,
                }}
                by={entry.requester}
                now={now}
              />
            </Under>
          </div>
        </Intro>

        {gone && (
          <Notice tone="window">
            This request is no longer open: it was challenged or carried out
            since you opened it. <Link to={entry.href}>See its page</Link>
          </Notice>
        )}

        <Facts>
          <ClosesIn end={end} />
          <div>
            <dt>Bounty</dt>
            <dd>{bounty || `0 ${coin}`}</dd>
            <dd>
              {!bounty
                ? 'None on this list'
                : isKlerosArbitrator(entry.chainId, entry.arbitrator)
                  ? 'If the jurors agree'
                  : 'If the arbitrator agrees'}
            </dd>
          </div>
          <div>
            <dt>Deposit to challenge</dt>
            <dd>
              {deposit ? (
                formatAmount(deposit, coin)
              ) : failed ? (
                '—'
              ) : (
                <SkeletonBlock $height="16px" $width="72px" />
              )}
            </dd>
            <dd>
              {failed && !deposit ? (
                <Button
                  type="button"
                  $variant="ghost"
                  $size="sm"
                  style={{ height: 16, padding: 0 }}
                  onClick={retry}
                >
                  Did not load. Try again
                </Button>
              ) : (
                'Back in full if you win'
              )}
            </dd>
          </div>
          <div>
            <dt>Listing policy</dt>
            <dd data-review-policy="">
              {policy.data?.fileURI ? (
                <ListingCriteriaLink
                  fileURI={policy.data.fileURI}
                  tcrAddress={entry.registry}
                  chainId={entry.chainId}
                >
                  Read it
                  <CurateIcon name="external" size={13} />
                </ListingCriteriaLink>
              ) : policy.isLoading ? (
                <SkeletonBlock $height="16px" $width="56px" />
              ) : (
                <Link to={listHref}>On the list</Link>
              )}
            </dd>
            <dd>What entries must meet</dd>
          </div>
        </Facts>

        {entry.removal && (
          <Part aria-label="Why it should be removed">
            <Heading>Why it should be removed</Heading>
            {entry.statement ? (
              <Reason>
                {entry.statement.title && <b>{entry.statement.title}</b>}
                {entry.statement.text && (
                  <EvidenceText text={entry.statement.text} />
                )}
                {entry.statement.file && (
                  <EvidenceFileLink fileURI={entry.statement.file} />
                )}
              </Reason>
            ) : (
              <Note>
                The requester gave no reason. Challenge the removal if the entry
                still meets the policy.
              </Note>
            )}
          </Part>
        )}

        <Part aria-label="What was submitted">
          <VisuallyHidden as="h3">What was submitted</VisuallyHidden>
          {entry.fields.length === 0 ? (
            <Notice tone="contested">
              This entry’s fields could not be read. Its page may show more.
            </Notice>
          ) : (
            <EntryFields fields={rows} />
          )}
        </Part>

        {/* Before the pictures: a screenshot takes the rest of the screen,
            and what a machine found should be seen without scrolling. */}
        <Part aria-label="Checks">
          <Heading>Checks</Heading>
          <Checks row={row} />
        </Part>

        {plates.length > 0 && (
          <Part aria-label="Pictures submitted">
            <Plates>
              {plates.map((image, at) => (
                <ImagePlate
                  key={`${row.key}-${image.field.label ?? at}`}
                  image={image}
                  layout="proof"
                />
              ))}
            </Plates>
          </Part>
        )}
      </Body>

      <Answers>
        <p data-hint={closed || own ? undefined : ''}>
          {closed
            ? 'A challenge can no longer reach this request.'
            : own
              ? 'You made this request.'
              : entry.removal
                ? 'Unchallenged, the entry can be removed when the time is up.'
                : 'Unchallenged, it can be accepted when the time is up.'}
        </p>
        <Checked
          type="button"
          $variant="secondary"
          aria-pressed={checked}
          title="Marks it in this browser only"
          onClick={onCheck}
        >
          {checked && <CurateIcon name="check" size={16} />}
          {checked ? 'Checked' : 'Mark as checked'}
          {keyHints && <KeyHint aria-hidden>E</KeyHint>}
        </Checked>
        {!closed && (
          <ButtonLink to={`${entry.href}?action=challenge`} $variant="primary">
            Challenge
            {keyHints && <KeyHint aria-hidden>C</KeyHint>}
          </ButtonLink>
        )}
      </Answers>
    </Pane>
  )
}

/** The panel before the queue has loaded. */
export const DetailSkeleton = () => (
  <Pane as="div" $padding="none" aria-hidden>
    <Bar />
    <Body>
      <Intro>
        <SkeletonBlock $height="48px" />
        <div>
          <SkeletonBlock $height="24px" $width="min(280px, 80%)" />
          <SkeletonBlock
            $height="14px"
            $width="min(360px, 100%)"
            style={{ marginTop: 10 }}
          />
        </div>
      </Intro>
      <SkeletonBlock $height="86px" />
      <SkeletonBlock $height="180px" />
    </Body>
  </Pane>
)

export default Detail
