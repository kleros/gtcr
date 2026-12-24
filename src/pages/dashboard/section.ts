import styled from 'styled-components'

/*
 * The dashboard's section heading: its title, and on the right whatever sets
 * or leads on from the section (a range, a link). The room above it is the
 * one gap between sections.
 */

export const SectionHead = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 16px;
  margin: 52px 0 16px;
`

export const SectionTitle = styled.h2`
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 0;
  color: var(--color-text);
  font-family: var(--font-display);
  font-size: 24px;
  line-height: 30px;
  font-weight: 500;
  letter-spacing: -0.03em;
`
