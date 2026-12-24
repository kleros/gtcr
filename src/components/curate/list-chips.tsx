import React from 'react'
import styled from 'styled-components'
import { Avatar as ListLogo } from 'pages/browse/avatar'

/*
 * The lists behind a queue of entries, as its filter: "All", then each list
 * with its logo, its name and how many of the entries are its own. One at a
 * time. On the dashboard's board and on the review page.
 */

const Chips = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;

  /* A phone's chips are one row that swipes, fading at its end to show it. */
  @media (max-width: 720px) {
    flex-wrap: nowrap;
    overflow-x: auto;
    padding-right: 32px;
    scrollbar-width: none;
    mask-image: linear-gradient(to right, #000 calc(100% - 32px), transparent);

    &::-webkit-scrollbar {
      display: none;
    }

    > button {
      flex: 0 0 auto;
    }
  }
`

const Chip = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  max-width: 100%;
  height: 32px;
  padding: 0 12px;
  border: 1px solid var(--glass-border);
  border-radius: var(--radius-pill);
  background: none;
  color: var(--color-muted);
  font-family: inherit;
  font-size: 13px;
  line-height: 18px;
  cursor: pointer;
  transition:
    background var(--motion),
    border-color var(--motion),
    color var(--motion);

  &[data-logo] {
    padding-left: 5px;
  }

  > span:not([data-picture]) {
    min-width: 0;
    max-width: var(--chip-name, 13em);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  > [data-picture] {
    display: inline-flex;
  }

  b {
    color: var(--color-text);
    font-weight: 500;
    font-variant-numeric: tabular-nums;
  }

  &:hover {
    border-color: var(--color-border-strong);
    color: var(--color-text);
  }

  &[aria-pressed='true'] {
    border-color: color-mix(in srgb, var(--color-primary) 55%, transparent);
    background: var(--color-primary-soft);
    color: var(--color-text);
  }

  &:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 2px;
  }

  /* A finger needs more than a cursor does. */
  @media (pointer: coarse) {
    height: 36px;
  }
`

const integer = new Intl.NumberFormat('en-US')

export interface ListChip {
  /** "<chain>:<address>", lowercase. */
  key: string
  title: string
  logo?: string | null
  count: number
}

export const ListChips = ({
  lists,
  total,
  capped = false,
  value,
  onChange,
  label,
  className,
  ...rest
}: {
  lists: ListChip[]
  /** What "All" counts. */
  total: number
  /** The read stopped at its limit: every count is at least this. */
  capped?: boolean
  /** The chosen list's key; undefined for all of them. */
  value?: string
  onChange: (key?: string) => void
  /** What the group does, for a screen reader. */
  label: string
  className?: string
  'data-many'?: boolean
}) => {
  const count = (value: number) =>
    `${integer.format(value)}${capped ? '+' : ''}`
  return (
    <Chips role="group" aria-label={label} className={className} {...rest}>
      <Chip
        type="button"
        aria-pressed={value === undefined}
        onClick={() => onChange(undefined)}
      >
        <span>All</span>
        <b>{count(total)}</b>
      </Chip>
      {lists.map((list) => (
        <Chip
          key={list.key}
          type="button"
          data-logo=""
          aria-pressed={value === list.key}
          title={list.title}
          onClick={() => onChange(list.key)}
        >
          <span data-picture="">
            <ListLogo
              uri={list.logo}
              seed={list.key.split(':')[1]}
              size={22}
              radius={7}
            />
          </span>
          <span>{list.title}</span>
          <b>{count(list.count)}</b>
        </Chip>
      ))}
    </Chips>
  )
}

export default ListChips
