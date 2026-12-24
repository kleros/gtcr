import React, { useEffect, useState } from 'react'
import styled from 'styled-components'
import useDocumentHead from 'hooks/use-document-head'
import { Heading, Page, Statement, Surface } from 'components/curate/primitives'
import { reveal } from 'components/curate/motion/reveal'
import Switch from 'components/ui/Switch'
import {
  analyticsRefusal,
  analyticsRunsHere,
  setAnalyticsOff,
  type Refusal,
} from 'utils/analytics'
import { PRIVATE_CLASS } from 'utils/analytics-privacy'

/*
 * Privacy (route /privacy): what Curate counts about its visits, and the
 * switch that turns it off, first. Every sentence is a promise, kept by
 * utils/analytics*.ts, utils/event-sink.ts and netlify/edge-functions or by
 * the PostHog project's settings (docs/analytics.md);
 * docs/analytics-cnil-record.md takes them one by one. Change them together.
 */

const UPDATED = '24 December 2026'

const Doc = styled.div`
  display: flex;
  flex-direction: column;
  gap: 40px;
  max-width: 760px;
  margin: 0 auto;

  > * {
    ${reveal}
  }

  @media (max-width: 720px) {
    gap: 32px;
  }
`

const Text = styled.div<{ $lede?: boolean }>`
  display: flex;
  flex-direction: column;
  gap: 12px;
  max-width: 68ch;
  color: var(--color-muted);
  font-size: ${({ $lede }) => ($lede ? '18px' : '16px')};
  line-height: ${({ $lede }) => ($lede ? '28px' : '26px')};
  text-wrap: pretty;

  p,
  ul {
    margin: 0;
  }

  ul {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding-left: 20px;
  }

  a {
    color: var(--color-primary);
  }

  @media (max-width: 720px) {
    font-size: ${({ $lede }) => ($lede ? '16px' : '15px')};
    line-height: 26px;
  }
`

const Hero = styled.header`
  display: flex;
  flex-direction: column;
  gap: 16px;
`

const Topic = styled.section`
  display: flex;
  flex-direction: column;
  gap: 10px;
`

const Choice = styled(Surface)`
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 6px 24px;
  align-items: center;

  p {
    margin: 0;
    color: var(--color-text);
    font-size: 15px;
    line-height: 22px;
  }

  small {
    grid-column: 1 / -1;
    color: var(--color-muted);
    font-size: var(--fs-small);
    line-height: 20px;
  }
`

const ChoiceName = styled.span`
  color: var(--color-text);
  font-size: var(--fs-subheading);
  line-height: var(--lh-subheading);
  font-weight: 500;
`

const OFF: Record<Refusal, string> = {
  choice: 'Off. Visits from this browser are not counted.',
  signal:
    'Off. Your browser asks sites not to track you, so your visits are not counted.',
  storage:
    'Off. This browser did not let Curate keep your choice, so this visit is not counted.',
}

const statusOf = (refusal?: Refusal): string => {
  if (refusal) return OFF[refusal]
  return analyticsRunsHere()
    ? 'On. Visits from this browser are counted, as described below.'
    : 'Curate is not counting visits on this site at the moment. Turn this off to stay out if it starts.'
}

/** The switch, and what holds right now in this browser. */
const CountingChoice = () => {
  const [refusal, setRefusal] = useState(analyticsRefusal)
  const read = () => setRefusal(analyticsRefusal())
  // The browser decided: there is nothing here to turn, or to keep.
  const decided = refusal === 'signal' || refusal === 'storage'

  // Turned on or off in another tab.
  useEffect(() => {
    window.addEventListener('storage', read)
    return () => window.removeEventListener('storage', read)
  }, [])

  return (
    <Choice className={PRIVATE_CLASS}>
      <ChoiceName id="count-visits">Count my visits</ChoiceName>
      <Switch
        checked={!refusal}
        disabled={decided}
        onChange={(on) => {
          setAnalyticsOff(!on)
          read()
        }}
        aria-labelledby="count-visits"
        aria-describedby="count-visits-status"
      />
      <p id="count-visits-status" role="status">
        {statusOf(refusal)}
      </p>
      <small>
        {!decided &&
          `Your choice is kept in this browser, for ${window.location.host} only. Clearing the site’s data clears it too. `}
        A browser that sends Do Not Track or Global Privacy Control is never
        counted.
      </small>
    </Choice>
  )
}

const Privacy = () => {
  useDocumentHead(
    'Privacy | Kleros Curate',
    'What Kleros Curate counts about its visits, without cookies and without wallet addresses, who handles it and how to turn it off.',
  )

  return (
    <Page>
      <Doc>
        <Hero>
          <Statement>Privacy</Statement>
          <Text $lede>
            <p>
              Curate counts how its pages are used, so we can see what works and
              what gets in the way. It does this without cookies and without
              your wallet address, and you can turn it off here.
            </p>
          </Text>
        </Hero>

        <CountingChoice />

        <Topic>
          <Heading>What is counted</Heading>
          <Text>
            <ul>
              <li>
                The pages you open, by kind, such as “an entry” or “a profile”.
                Which list you are on is noted; which entry or profile is not.
              </li>
              <li>
                When a page is opened, how long it stays open and how far down
                it is scrolled.
              </li>
              <li>
                The buttons you press, by their words, and the links you follow,
                by the kind of page they lead to. A link to another site is
                noted without the site’s name, unless it is one of ours.
              </li>
              <li>
                Steps such as starting a submission, connecting a wallet,
                uploading a file or sending a transaction, with the network and
                what it was for.
              </li>
              <li>The site you came from, by its name alone.</li>
              <li>
                Your browser, by name and main version, your system by name, and
                whether you are on a phone, a tablet or a computer.
              </li>
            </ul>
          </Text>
        </Topic>

        <Topic>
          <Heading>What is never sent</Heading>
          <Text>
            <p>
              Your wallet address, a transaction’s hash, the entry or profile
              you are reading, what you type or search for, the names of your
              files, and the page you were on before Curate. Your screen is not
              recorded, and nothing is used for advertising.
            </p>
            <p>
              One limit to know about: transactions are public. If you send one,
              the time noted here could be matched with the blockchain by
              someone who can see our counts. We do not do that, and only the
              few people who work with these counts can open them.
            </p>
          </Text>
        </Topic>

        <Topic>
          <Heading>Your IP address</Heading>
          <Text>
            <p>
              Every site you open sees your IP address. Before a count leaves
              Curate for our analytics service, the end of the address is cut
              off. The service mixes the rest with the kind of browser, system
              and device you use and a secret that changes every day, to tell
              one visitor from another until the day is over. It does not store
              the address, deletes the secret within days, and works out no
              location.
            </p>
          </Text>
        </Topic>

        <Topic>
          <Heading>Who handles it, and for how long</Heading>
          <Text>
            <p>
              <a
                href="https://posthog.com/privacy"
                target="_blank"
                rel="noopener noreferrer"
              >
                PostHog
              </a>
              , an analytics service, handles the counts for us on servers in
              Frankfurt, Germany. It keeps them for one year and may not use
              them for its own ends. Nobody else gets them, and we combine them
              with nothing.
            </p>
          </Text>
        </Topic>

        <Topic>
          <Heading>Cookies and storage</Heading>
          <Text>
            <p>
              Counting leaves nothing in your browser: no cookie, no identifier.
              Turning it off does, as one entry that says so. Curate itself also
              keeps your theme, your drafts and similar settings there, for your
              own use.
            </p>
          </Text>
        </Topic>

        <Topic>
          <Heading>Page speed, measured by Netlify</Heading>
          <Text>
            <p>
              Netlify, which hosts Curate, adds a small script of its own to
              measure how fast pages load. It sends Netlify the path of the page
              you opened, a profile’s address included, the kind of browser and
              system you use and the size of your screen. It keeps nothing in
              your browser. The switch above does not control it.
            </p>
          </Text>
        </Topic>

        <Topic>
          <Heading>AI agents and other programs</Heading>
          <Text>
            <p>
              When an AI agent or another program reads Curate, we note the name
              it gives, the page it reads and the format it asks for, to learn
              whether agents find the files made for them. We do not note its IP
              address.
            </p>
          </Text>
        </Topic>

        <Topic>
          <Heading>Your rights</Heading>
          <Text>
            <p>
              We count visits because we have a legitimate interest in knowing
              how Curate is used (Article 6(1)(f) of the GDPR). You can object
              at any time with the switch above. You can also ask us for access
              to your data, to correct or delete it, or to limit its use.
              Nothing here carries your name, so we can rarely tell which counts
              are yours.
            </p>
            <p>
              You can complain to the{' '}
              <a
                href="https://www.cnil.fr/en/home"
                target="_blank"
                rel="noopener noreferrer"
              >
                CNIL
              </a>
              , the French data protection authority.
            </p>
          </Text>
        </Topic>

        <Topic>
          <Heading>Who we are</Heading>
          <Text>
            <p>
              Coopérative Kleros (SCIC SAS), 2 bis rue Dupont de l’Eure, 75020
              Paris, France, registered in Paris under number 841 671 902. Write
              to{' '}
              <a href="mailto:cooperative@kleros.io">cooperative@kleros.io</a>{' '}
              about anything on this page.
            </p>
          </Text>
        </Topic>

        <Topic>
          <Heading>What this page leaves out</Heading>
          <Text>
            <p>
              This page is about counting visits. Using Curate also involves
              your wallet, public blockchains and the services that read them,
              IPFS for files, Kleros Atlas, where you sign in to upload them,
              and Google, for the fonts. Those services see your IP address, as
              any site does. What you submit to a list is public and cannot be
              taken back.
            </p>
            <p>Last updated on {UPDATED}.</p>
          </Text>
        </Topic>
      </Doc>
    </Page>
  )
}

export default Privacy
