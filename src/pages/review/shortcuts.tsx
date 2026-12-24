import React, { useCallback, useEffect, useRef, useState } from 'react'
import styled from 'styled-components'
import { Modal, Switch } from 'components/ui'
import { readStoredDraft, writeStoredDraft } from 'utils/stored-draft'

/*
 * One key per action, for a reader going through many entries. They answer
 * only while nothing else would take the key: never with Ctrl, Alt or Cmd
 * held, in a field, or under a dialog. A single letter can also be typed by
 * accident or by speech input, so they can be turned off (WCAG 2.1.4); the
 * choice is kept in this browser.
 */

const KEY = 'curate-review-shortcuts'

export interface Shortcut {
  /** KeyboardEvent.key, lowercase; several keys can do the same. */
  keys: string[]
  /** What it does, as the dialog lists it. */
  label: string
  run: () => void
}

/**
 * The key belongs to something else: a field, an open menu or a dialog. The
 * wallet's own dialog keeps its fields in a shadow root, which the event's
 * path sees through.
 */
const taken = (event: KeyboardEvent) => {
  const [target] = event.composedPath()
  return (
    (target instanceof HTMLElement &&
      (target.isContentEditable ||
        ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) ||
        !!target.closest('[role="menu"], [role="listbox"]'))) ||
    // AppKit's window has its dialog role inside a shadow root.
    !!document.querySelector('[role="dialog"], w3m-modal.open')
  )
}

export const useShortcuts = (
  shortcuts: Shortcut[],
  /** Off while something covers the page. */
  listening = true,
) => {
  const [on, setOn] = useState(() => readStoredDraft(KEY) !== 'off')
  const [open, setOpen] = useState(false)
  const latest = useRef(shortcuts)
  latest.current = shortcuts

  useEffect(() => {
    if (!listening) return undefined
    const press = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat) return
      if (event.metaKey || event.ctrlKey || event.altKey) return
      if (taken(event)) return
      if (event.key === '?') {
        event.preventDefault()
        setOpen(true)
        return
      }
      if (!on) return
      const key = event.key.toLowerCase()
      const shortcut = latest.current.find(({ keys }) => keys.includes(key))
      if (!shortcut) return
      event.preventDefault()
      shortcut.run()
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [on, listening])

  const change = useCallback((next: boolean) => {
    setOn(next)
    writeStoredDraft(KEY, next ? 'on' : 'off')
  }, [])

  return {
    on,
    show: useCallback(() => setOpen(true), []),
    dialog: (
      <ShortcutsDialog
        shortcuts={shortcuts}
        open={open}
        on={on}
        onChange={change}
        onClose={() => setOpen(false)}
      />
    ),
  }
}

/** A key's cap, on a button or in the dialog. */
export const Key = styled.kbd`
  display: inline-grid;
  place-items: center;
  min-width: 20px;
  height: 20px;
  padding: 0 5px;
  border: 1px solid var(--glass-border);
  border-radius: 6px;
  color: inherit;
  font-family: var(--font-sans);
  font-size: 11px;
  line-height: 1;
  font-weight: 500;
  text-transform: capitalize;
`

/** The cap beside a button's own words: only where there is a keyboard. */
export const KeyHint = styled(Key)`
  border-color: color-mix(in srgb, currentColor 35%, transparent);
  opacity: 0.8;

  @media (max-width: 1000px), (hover: none), (pointer: coarse) {
    display: none;
  }
`

const Lines = styled.dl`
  display: grid;
  gap: 0;
  margin: 0;

  > div {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding: 10px 0;
    border-top: 1px solid var(--glass-border);
  }

  > div:first-child {
    border-top: 0;
  }

  dt {
    color: var(--color-text);
    font-size: 14px;
    line-height: 20px;
  }

  dd {
    display: flex;
    gap: 6px;
    margin: 0;
    color: var(--color-muted);
  }

  &[data-off] dd {
    opacity: 0.45;
  }
`

const Toggle = styled.label`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 8px;
  padding: 12px 14px;
  border-radius: var(--radius);
  background: var(--color-raised);
  color: var(--color-text);
  font-size: 14px;
  line-height: 20px;
  cursor: pointer;
`

const NAMES: Record<string, string> = { arrowdown: '↓', arrowup: '↑' }

const ShortcutsDialog = ({
  shortcuts,
  open,
  on,
  onChange,
  onClose,
}: {
  shortcuts: Shortcut[]
  open: boolean
  on: boolean
  onChange: (on: boolean) => void
  onClose: () => void
}) => (
  <Modal
    visible={open}
    title="Keyboard shortcuts"
    footer={null}
    width={440}
    onCancel={onClose}
  >
    <Toggle>
      Use one key per action
      <Switch checked={on} onChange={onChange} />
    </Toggle>
    <Lines data-off={on ? undefined : ''}>
      {shortcuts.map(({ keys, label }) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>
            {keys.map((key) => (
              <Key key={key}>{NAMES[key] ?? key}</Key>
            ))}
          </dd>
        </div>
      ))}
      <div>
        <dt>Show these shortcuts</dt>
        <dd style={{ opacity: 1 }}>
          <Key>?</Key>
        </dd>
      </div>
    </Lines>
  </Modal>
)
