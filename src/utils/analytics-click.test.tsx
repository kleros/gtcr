import { afterEach, describe, expect, it } from 'vitest'
import { clickOf } from './analytics-click'

/*
 * What a click may say: a button's words or a link's destination. Never what
 * was typed, what a link is called, or anything inside a private element.
 */

const PERSON = '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045'

/** The click on the element marked data-hit. */
const clicked = (html: string) => {
  document.body.innerHTML = html
  return clickOf(document.querySelector('[data-hit]'))
}

afterEach(() => {
  document.body.innerHTML = ''
})

describe('clickOf', () => {
  it('names a button by its words, whatever part of it was hit', () => {
    expect(
      clicked('<button><svg data-hit></svg> Submit <b>Token</b></button>'),
    ).toEqual({ label: 'Submit Token' })
  })

  it('takes the name a button has for screen readers first', () => {
    expect(
      clicked('<button data-hit aria-label="Next page">›</button>'),
    ).toEqual({ label: 'Next page' })
  })

  // "Export CSV" holds the word it shows while it runs, on top of its own.
  it('takes the words a button shows, not those it hides', () => {
    document.body.innerHTML =
      '<button><span>Exporting…</span><span>Export CSV</span></button>'
    const button = document.querySelector('button')
    // jsdom draws nothing, so it cannot tell.
    Object.defineProperty(button, 'innerText', { value: 'Export CSV\n' })
    expect(clickOf(button)).toEqual({ label: 'Export CSV' })
  })

  it.each(['button', 'menuitem', 'option', 'radio', 'switch', 'tab'])(
    'counts a control with the role %s',
    (role) => {
      expect(clicked(`<div role="${role}" data-hit>Stake</div>`)).toEqual({
        label: 'Stake',
      })
    },
  )

  it('names a link by where it leads, never by its text', () => {
    expect(
      clicked(`<a href="/address/${PERSON}"><span data-hit>Vitalik</span></a>`),
    ).toEqual({ destination: '/address/:address' })
    expect(
      clicked('<a href="https://etherscan.io/tx/0x1" data-hit>My tx</a>'),
    ).toEqual({ destination: 'external' })
  })

  it('leaves the text of a link that acts as an option out too', () => {
    expect(
      clicked('<a role="option" href="/browse" data-hit>What I typed</a>'),
    ).toEqual({ destination: '/browse' })
  })

  it('says nothing of a click inside a private element', () => {
    expect(
      clicked(
        '<div class="ph-no-capture"><button data-hit>12.4 xDAI</button></div>',
      ),
    ).toBeUndefined()
    expect(
      clicked('<a class="ph-no-capture" href="/browse" data-hit>Mine</a>'),
    ).toBeUndefined()
  })

  it('says nothing of a click on a field, on text or on nothing', () => {
    expect(clicked('<input data-hit value="secret" />')).toBeUndefined()
    expect(
      clicked('<label>Name <textarea data-hit>secret</textarea></label>'),
    ).toBeUndefined()
    expect(clicked('<p data-hit>Some text</p>')).toBeUndefined()
    expect(clicked('<button data-hit><svg></svg></button>')).toBeUndefined()
    expect(clickOf(null)).toBeUndefined()
    expect(clickOf(window)).toBeUndefined()
  })
})
