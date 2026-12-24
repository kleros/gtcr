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
              Curate can count how its pages are used, so we can see what works
              and what gets in the way. It does this without cookies and without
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
              <li>
                The time of each of these, how long a page stays open and how
                far down it is scrolled.
              </li>
            </ul>
          </Text>
        </Topic>

        <Topic>
          <Heading>What the counts never hold</Heading>
          <Text>
            <p>
              Your wallet address, a transaction’s hash, the entry or profile
              you are reading, what you type or search for, the names of your
              files, and the page you were on before Curate. Your screen is not
              recorded, and nothing is used for advertising.
            </p>
            <p>
              One limit to know about: blockchains are public. If you send a
              transaction, or do something only one person can, such as change
              the settings of a list you govern, someone who sees our counts
              could match them with the blockchain and find your address. We do
              not do that, and we let only the few people who work with these
              counts open them.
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
              and device you use and a secret that changes every day. This makes
              a code that tells one visitor from another for that day. The code
              stays with the counts, so what one visitor did in a day can be
              seen together; the next day it is a new one. The service does not
              store the address, deletes the secret within days, and works out
              no location.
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
              , an analytics service, handles the counts for us and stores them
              in Frankfurt, Germany. It uses them to provide its service to us,
              and we keep its setting for training AI models on them off. It
              deletes them after one year. Its clean-up can take up to two
              months more, and its backups two weeks after that.
            </p>
            <p>
              The counts reach it through Cloudflare and Netlify, the companies
              that deliver Curate’s pages. All three are American, so the counts
              may also be handled in the United States and other countries
              outside the EU, under the safeguards EU law asks for. Write to us
              for a copy of them. We give the counts to nobody else and combine
              them with nothing.
            </p>
          </Text>
        </Topic>

        <Topic>
          <Heading>Cookies and storage</Heading>
          <Text>
            <p>
              Counting leaves nothing in your browser: no cookie, no identifier.
              Turning it off does, as one entry that says so. Curate itself also
              keeps your theme, your drafts, the wallet you connected, your
              sign-in to Kleros Atlas and similar things there, for your own
              use.
            </p>
          </Text>
        </Topic>

        <Topic>
          <Heading>Page speed, measured by Netlify</Heading>
          <Text>
            <p>
              Netlify, the American company that hosts Curate, adds a small
              script of its own to measure how fast pages load. It sends Netlify
              the path of the page you opened, which says which profile or entry
              it is, the kind of browser and system you use, whether it is a
              phone or a computer, and the size of your screen. Netlify also
              sees your IP address, as any site does, and shows us the results
              for up to 30 days. The script keeps nothing in your browser.
              Neither the switch above nor Do Not Track or Global Privacy
              Control stops it: to object, write to us.
            </p>
          </Text>
        </Topic>

        <Topic>
          <Heading>AI agents and other programs</Heading>
          <Text>
            <p>
              When an AI agent or another program reads Curate, we send PostHog
              how it names itself (its whole user agent), the page or file it
              reads, with the list and the network, and the format it asks for,
              to learn whether agents find the files made for them. We do not
              send its IP address. The switch above does not reach programs, but
              one that sends Do Not Track or Global Privacy Control is left out.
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
