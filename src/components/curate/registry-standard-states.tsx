import React from 'react'
import styled from 'styled-components'
import { useMediaQuery } from 'pages/guide/hooks'
import { EmptyState, Grid, SkeletonBlock, Surface } from './primitives'
import type { RegistryLayout } from './registry-shared-layout'

/*
 * What stands in for a list's entries: a skeleton shaped like the layout it
 * replaces, so nothing jumps when they land, and an empty state whose words
 * and action the page picks from why the list is empty.
 */

const Rows = styled.div`
  overflow: hidden;
  border: 1px solid var(--glass-border);
  border-radius: var(--radius-lg);
  background: var(--color-surface);
  box-shadow:
    inset 0 1px 0 var(--glass-highlight),
    var(--shadow-card);

  > div {
    display: grid;
    grid-template-columns: 1.3fr 1.2fr 1fr 1fr 1fr;
    align-items: center;
    gap: 32px;
    height: 48px;
    padding: 0 16px;
    border-bottom: 1px solid var(--glass-border);
  }

  /* The table's heading. */
  > div[data-heading] {
    height: 39px;
    background: var(--color-raised);
  }

  > div:last-child {
    border-bottom: 0;
  }

  /* A phone's rows: a name over an address, the status at the right. */
  @media (max-width: 720px) {
    > div {
      grid-template-columns: minmax(0, 1fr) 84px;
      gap: 0 12px;
      height: 63px;
      padding: 0 14px;
    }
  }
`

const TwoLines = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;

  &:last-child {
    align-items: flex-end;
  }
`

const CardSkeleton = styled(SkeletonBlock)`
  border-radius: var(--radius-lg);
`

const WIDTHS = ['72%', '86%', '64%', '58%', '70%']

export const RegistryListSkeleton = ({
  layout,
}: {
  layout: RegistryLayout
}) => {
  const phone = useMediaQuery('(max-width: 720px)')
  if (layout === 'cards')
    return (
      <Grid $min={272} aria-hidden>
        {Array.from({ length: phone ? 3 : 8 }).map((_, index) => (
          <CardSkeleton key={index} $height="265px" />
        ))}
      </Grid>
    )
  if (phone)
    return (
      <Rows aria-hidden>
        {Array.from({ length: 8 }).map((_, row) => (
          <div key={row}>
            <TwoLines>
              <SkeletonBlock $width="64%" $height="12px" />
              <SkeletonBlock $width="46%" $height="10px" />
            </TwoLines>
            <TwoLines>
              <SkeletonBlock $width="100%" $height="12px" />
              <SkeletonBlock $width="62%" $height="10px" />
            </TwoLines>
          </div>
        ))}
      </Rows>
    )
  return (
    <Rows aria-hidden>
      <div data-heading="">
        {WIDTHS.map((width) => (
          <SkeletonBlock key={width} $width="44%" $height="8px" />
        ))}
      </div>
      {Array.from({ length: 10 }).map((_, row) => (
        <div key={row}>
          {WIDTHS.map((width) => (
            <SkeletonBlock key={width} $width={width} $height="12px" />
          ))}
        </div>
      ))}
    </Rows>
  )
}

export const RegistryEmpty = ({
  title,
  line,
  action,
}: {
  title: string
  line?: string
  action?: React.ReactNode
}) => (
  <Surface $padding="none">
    <EmptyState icon="list" titleAs="h2" title={title} action={action}>
      {line}
    </EmptyState>
  </Surface>
)
