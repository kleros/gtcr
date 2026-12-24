import React from 'react'
import styled from 'styled-components'
import { READ_LISTS } from 'config/list-readers'

/*
 * Who reads the lists, as their own logos in the page's ink: what a list is
 * worth, said once under the home page's hero. A logo is drawn only while
 * config/list-readers.ts names its product as the reader of some list, and
 * links to the page that says so. The landing page draws the same files
 * (public/readers/).
 */

export const LOGOS = [
  { name: 'Etherscan', src: '/readers/etherscan.png', width: 104, height: 23 },
  { name: 'MetaMask', src: '/readers/metamask.png', width: 56, height: 28 },
  { name: 'Ledger', src: '/readers/ledger.png', width: 82, height: 22 },
  {
    name: 'Blockscout',
    src: '/readers/blockscout.png',
    width: 123,
    height: 18,
  },
]

const Strip = styled.section`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 16px 44px;
  margin: 0 0 32px;

  > p {
    margin: 0;
    color: var(--color-muted);
    font-size: var(--fs-body);
    line-height: var(--lh-body);
  }

  ul {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 16px 44px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  a {
    display: flex;
    align-items: center;
    min-height: 32px;
    opacity: 0.62;
    transition: opacity var(--motion);
  }

  a:hover,
  a:focus-visible {
    opacity: 1;
  }

  a:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 4px;
    border-radius: 4px;
  }

  /* The files are white: the page's ink is laid over their shape. */
  span {
    display: block;
    background: var(--color-text);
    mask: var(--logo) center / contain no-repeat;
  }

  @media (max-width: 720px) {
    gap: 10px;
    margin-bottom: 26px;

    > p {
      flex-basis: 100%;
    }

    ul {
      gap: 8px 16px;
    }

    /* All four in one row of a 360px screen. */
    span {
      zoom: 0.74;
    }
  }
`

const readers = READ_LISTS.flatMap((list) => list.readers)
export const DRAWN_READERS = LOGOS.flatMap((logo) => {
  const reader = readers.find(({ name }) => name === logo.name)
  return reader ? [{ ...logo, reader }] : []
})

export const ReadersStrip = () => (
  <Strip aria-label="Who reads the lists">
    <p>The lists are read by</p>
    <ul>
      {DRAWN_READERS.map(({ name, src, width, height, reader }) => (
        <li key={name}>
          <a
            href={reader.source}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${name}: ${reader.use} (opens in a new tab)`}
            title={`${name} ${reader.use}`}
          >
            <span
              style={{
                ['--logo' as string]: `url("${src}")`,
                width,
                height,
              }}
            />
          </a>
        </li>
      ))}
    </ul>
  </Strip>
)

export default ReadersStrip
