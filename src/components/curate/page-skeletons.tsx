import React from 'react'
import { useParams } from 'react-router-dom'
import styled from 'styled-components'
import useDocumentHead from 'hooks/use-document-head'
import useStoredLayout from 'hooks/use-stored-layout'
import { unnamedTitle } from 'utils/page-title'
import {
  ClockSkeleton,
  Hero,
  HeroAside,
  HeroFields,
  HeroLeft,
  HeroMain,
  HeroSide,
} from './item-hero'
import { Page, SkeletonBlock, VisuallyHidden } from './primitives'
import { RegistryListSkeleton } from './registry-standard-states'

/*
 * A list's and an entry's page before anything about them is known: the page
 * they will be, in blocks, each where its part will stand. Both kinds of list
 * share the shape, so the kind can still be on its way.
 */

/* As tall as the screen: the footer waits below the fold instead of showing
   first and jumping away as the page arrives. */
const Shell = styled(Page)`
  min-height: calc(100vh - var(--app-bar-height, 64px));
`

/** A pill, like the buttons and menus it stands for. */
const Pill = styled(SkeletonBlock)`
  flex: 0 0 auto;
  border-radius: var(--radius-pill);
`

const Head = styled.div`
  display: grid;
  grid-template-columns: 56px minmax(0, 1fr) 320px;
  gap: 0 18px;
  align-items: start;
  min-height: 98px;

  @media (max-width: 960px) {
    grid-template-columns: 56px minmax(0, 1fr);
    min-height: 184px;
  }

  @media (max-width: 520px) {
    grid-template-columns: 48px minmax(0, 1fr);
    min-height: 238px;
  }
`

const Logo = styled(SkeletonBlock)`
  height: 56px;
  border-radius: 16px;

  @media (max-width: 520px) {
    height: 48px;
    border-radius: 14px;
  }
`

const Lines = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 12px;
  min-width: 0;
  padding-top: 4px;
`

const Action = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 12px;

  @media (max-width: 960px) {
    grid-column: 1 / -1;
    align-items: flex-start;
    align-self: end;
  }

  @media (max-width: 520px) {
    margin-bottom: 14px;

    > :first-child {
      width: 100%;
    }
  }
`

const Across = styled.div<{ $gap: number; $height: number; $top: number }>`
  display: flex;
  align-items: center;
  gap: ${({ $gap }) => $gap}px;
  height: ${({ $height }) => $height}px;
  margin-top: ${({ $top }) => $top}px;
  overflow: hidden;
`

/* Where the rules are, with the line of facts a tablet puts under them. */
const Bar = styled(Across)`
  @media (max-width: 1000px) {
    align-items: flex-start;
    height: 54px;
    padding-top: 10px;
  }

  @media (max-width: 560px) {
    align-items: center;
    height: 40px;
    margin-top: 10px;
    padding-top: 0;
  }
`

const Tabs = styled(Across)`
  box-shadow: inset 0 -1px 0 var(--glass-border);

  @media (max-width: 720px) {
    margin-right: calc(-1 * var(--horizontal-padding));
    margin-left: calc(-1 * var(--horizontal-padding));
    padding-left: var(--horizontal-padding);
  }
`

const Tools = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin: 16px 0;

  > :nth-child(1) {
    flex: 1 1 180px;
    max-width: 420px;
    border-radius: 12px;
  }

  > :nth-child(3) {
    margin-left: auto;
  }

  @media (max-width: 720px) {
    margin: 14px 0;

    > :nth-child(1) {
      flex-basis: 100%;
      max-width: none;
      height: 44px;
    }

    > :nth-child(3) {
      width: 96px;
      margin-left: -2px;
    }

    > :nth-child(4) {
      width: 38px;
      margin-left: auto;
    }
  }
`

const TAB_WIDTHS = [58, 156, 82, 128, 176]

export const ListPageSkeleton = () => {
  const [layout] = useStoredLayout('entries', 'table')
  const { tcrAddress } = useParams<{ tcrAddress: string }>()
  useDocumentHead(unnamedTitle('List', tcrAddress))
  return (
    <Shell aria-busy="true">
      <VisuallyHidden role="status">Loading the list</VisuallyHidden>
      <div aria-hidden>
        <Head>
          <Logo />
          <Lines>
            <SkeletonBlock $width="min(240px, 80%)" $height="26px" />
            <SkeletonBlock $width="min(280px, 100%)" $height="18px" />
            <SkeletonBlock $width="min(380px, 100%)" $height="14px" />
          </Lines>
          <Action>
            <Pill $width="200px" $height="44px" />
            <SkeletonBlock $width="min(320px, 100%)" $height="10px" />
          </Action>
        </Head>
        <Bar $gap={24} $height={32} $top={18}>
          <SkeletonBlock $width="96px" $height="12px" />
          <SkeletonBlock $width="88px" $height="12px" />
          <SkeletonBlock $width="96px" $height="12px" />
        </Bar>
        <Tabs $gap={26} $height={44} $top={18}>
          {TAB_WIDTHS.map((width) => (
            <SkeletonBlock
              key={width}
              $width={`${width}px`}
              $height="12px"
              style={{ flex: '0 0 auto' }}
            />
          ))}
        </Tabs>
        <Tools>
          <SkeletonBlock $height="38px" />
          <Pill $width="118px" $height="38px" />
          <Pill $width="132px" $height="38px" />
          <Pill $width="96px" $height="38px" />
        </Tools>
        <RegistryListSkeleton layout={layout === 'cards' ? 'cards' : 'table'} />
      </div>
    </Shell>
  )
}

const Field = styled.div`
  display: grid;
  grid-template-columns: 180px minmax(0, 1fr);
  gap: 6px 16px;
  align-items: center;
  min-height: 44px;

  @media (max-width: 720px) {
    grid-template-columns: minmax(0, 1fr);
    align-content: center;
    min-height: 60px;
  }
`

const FIELD_WIDTHS = ['68%', '34%', '26%', '18%', '46%']

export const EntryPageSkeleton = () => {
  const { itemID } = useParams<{ itemID: string }>()
  useDocumentHead(unnamedTitle('Entry', itemID))
  return (
    <Shell aria-busy="true">
      <VisuallyHidden role="status">Loading the entry</VisuallyHidden>
      <div aria-hidden>
        <Across $gap={10} $height={24} $top={0}>
          <SkeletonBlock $width="120px" $height="12px" />
          <SkeletonBlock $width="90px" $height="12px" />
        </Across>
        <Hero label="">
          <HeroLeft>
            <HeroMain>
              <SkeletonBlock $height="38px" $width="min(420px, 100%)" />
              <SkeletonBlock $height="18px" $width="min(320px, 100%)" />
            </HeroMain>
            <HeroFields>
              <div>
                {FIELD_WIDTHS.map((width) => (
                  <Field key={width}>
                    <SkeletonBlock $width="96px" $height="12px" />
                    <SkeletonBlock $width={width} $height="14px" />
                  </Field>
                ))}
              </div>
            </HeroFields>
          </HeroLeft>
          <HeroAside>
            <HeroSide>
              <ClockSkeleton />
            </HeroSide>
          </HeroAside>
        </Hero>
      </div>
    </Shell>
  )
}
