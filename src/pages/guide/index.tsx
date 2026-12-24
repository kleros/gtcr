import React, { useEffect, useRef, useState } from 'react'
import styled from 'styled-components'
import { Link } from 'react-router-dom'
import useDocumentHead from 'hooks/use-document-head'
import { NETWORKS } from 'config/networks'
import { listOfListsHref } from 'pages/browse/view'
import useDisplayedChainId from './use-displayed-chain-id'
import { CurateIcon } from 'components/curate/icons'
import { VERIFIED_LABEL, VerifiedBadge } from 'components/curate/verified-badge'
import {
  Button,
  ButtonAnchor,
  ButtonLink,
  ChainLabel,
  Label,
  Page,
  Small,
  Surface,
} from 'components/curate/primitives'
import { reveal } from 'components/curate/motion/reveal'
import { TableOfContents, useJump } from './table-of-contents'
import { LifecycleSchematic } from './lifecycle-schematic'
import { StakeSchematic } from './stake-schematic'
import { AppealWindow } from './appeal-window'
import { OpenNow } from './open-now'
import {
  DESKTOP_QUERY,
  useInView,
  useMediaQuery,
  useReducedMotion,
} from './hooks'
import {
  AGENT_FILES,
  AGENT_PROMPT,
  CHALLENGE_STEPS,
  COSTS,
  COSTS_NOTE,
  DECISIONS,
  DISPUTE_STEPS,
  GLOSSARY,
  LEGEND,
  OUTCOMES,
  SECTIONS,
  SKILL_SUMMARY,
  SOURCES,
  STAKE_COMPARE,
  STAKE_EDGE_CASES,
  STAKE_ROLES,
  SUBMIT_STEPS,
  sectionLabel,
} from './content'
import {
  Aside,
  CompareTable,
  Costs,
  DefinitionGrid,
  External,
  FileRow,
  FileRows,
  GuideSection,
  Lead,
  OutcomeTable,
  Prose,
  RolePair,
  SectionTitle,
  SeeLinks,
  SourceGrid,
  StatusLegend,
  Steps,
  VisuallyHidden,
} from './parts'

/*
 * Guide (route /guide): the one page where text is the product. A sticky
 * table of contents follows the reader; the lifecycle draws itself
 * in; sections open with display headings and read at a 68ch
 * measure. Deposits are told as money that comes back and bounties to earn,
 * both sides at once. The agent skill is offered in the hero and is the
 * second section, so agent builders find it without reading every rule
 * first (the footer's link reads "Guide & Skills"). Every mechanism follows
 * the public Kleros documentation (and, for Stake Curate, the PermanentGTCR
 * contract). Deposits and periods are never given as figures, because each
 * list and court sets its own; the one figure is the live count of requests
 * open to challenge.
 */

const COPIED_FOR_MS = 1600

/* ---------- Layout ---------- */

const Layout = styled.div`
  display: grid;
  grid-template-columns: 196px minmax(0, 1fr);
  column-gap: clamp(40px, 4.4vw, 80px);
  align-items: stretch;

  @media (max-width: 1023px) {
    grid-template-columns: minmax(0, 1fr);
  }
`

const RailColumn = styled.div`
  min-width: 0;
  ${reveal}
`

const Doc = styled.div`
  display: flex;
  flex-direction: column;
  min-width: 0;
  max-width: 980px;
`

/* ---------- Hero ---------- */

const Hero = styled.header`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 20px;

  > * {
    ${reveal}
  }
`

/* Two sentences, the earning one in the accent on its own lines. */
const Title = styled.h1`
  margin: 0;
  max-width: 25ch;
  color: var(--color-text);
  font-family: var(--font-display);
  font-size: clamp(38px, 2.8vw + 18px, 60px);
  line-height: 1.02;
  font-weight: 500;
  letter-spacing: -0.035em;
  text-wrap: balance;

  em {
    display: block;
    font-style: normal;
    color: var(--color-primary);
  }
`

const Lede = styled.p`
  margin: 0;
  max-width: 52ch;
  color: var(--color-muted);
  font-size: 18px;
  line-height: 28px;

  @media (max-width: 720px) {
    font-size: 16px;
    line-height: 26px;
  }
`

/* The skill, offered where agent builders land: one line of what it does
   and a jump to the section with the prompt and the files. */
const AgentCallout = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 12px 24px;
  align-items: center;
  width: 100%;
  max-width: 760px;
  margin-top: 8px;
  padding: 16px 18px;
  border: 1px solid var(--glass-border);
  border-radius: var(--radius);
  background: var(--color-surface);
  box-shadow: inset 0 1px 0 var(--glass-highlight);

  @media (max-width: 600px) {
    grid-template-columns: 1fr;
    padding: 14px 16px;

    > a {
      justify-self: start;
    }
  }
`

const AgentText = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;

  strong {
    margin-top: 2px;
    color: var(--color-text);
    font-size: 16px;
    line-height: 24px;
    font-weight: 500;
    text-wrap: balance;
  }
`

/* ---------- Featured lifecycle ---------- */

const LifecyclePanel = styled(Surface)`
  display: flex;
  flex-direction: column;
  gap: 24px;
  margin-top: 56px;
  padding: 26px 28px 24px;
  scroll-margin-top: 24px;
  ${reveal}

  /* Focus lands here only by code, after a jump from the contents. */
  &:focus {
    outline: none;
  }

  @media (max-width: 1023px) {
    margin-top: 24px;
    scroll-margin-top: 64px;
  }

  @media (max-width: 720px) {
    padding: 20px 16px;
  }
`

const PanelTop = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
`

const Facts = styled.dl`
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 20px 28px;
  margin: 0;
  padding-top: 22px;
  border-top: 1px solid var(--glass-border);

  > div {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
  }

  dt {
    margin: 0;
  }

  dd {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin: 0;
  }

  dd > b {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    color: var(--color-text);
    font-size: 15px;
    line-height: 22px;
    font-weight: 500;
    letter-spacing: -0.005em;
  }

  dd > span {
    color: var(--color-muted);
    font-size: var(--fs-small);
    line-height: var(--lh-small);
  }

  @media (max-width: 1180px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  @media (max-width: 480px) {
    grid-template-columns: 1fr;
  }
`

/* ---------- Agents ---------- */

const PromptCard = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 12px 20px;
  align-items: center;
  max-width: 760px;
  padding: 16px 18px;
  border: 1px solid var(--glass-border);
  border-radius: var(--radius);
  background: var(--color-surface);
  box-shadow: inset 0 1px 0 var(--glass-highlight);

  code {
    display: block;
    margin-top: 6px;
    color: var(--color-text);
    font-family: var(--font-mono);
    font-size: 13px;
    line-height: 20px;
    overflow-wrap: anywhere;
  }

  @media (max-width: 600px) {
    grid-template-columns: 1fr;
  }
`

const Actions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
`

/* ---------- Stake Curate ---------- */

const StakePanel = styled(Surface)`
  display: flex;
  flex-direction: column;
  gap: 20px;
  padding: 22px 28px 26px;

  @media (max-width: 720px) {
    padding: 18px 16px 20px;
  }
`

const ReplayIcon = () => (
  <svg
    width="14"
    height="14"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    aria-hidden
  >
    <path d="M2.5 8a5.5 5.5 0 1 0 1.6-3.9" />
    <path d="M2.5 2.5v3h3" />
  </svg>
)

const Replay = ({ onReplay, what }: { onReplay: () => void; what: string }) => (
  <Button
    type="button"
    $variant="ghost"
    $size="sm"
    onClick={onReplay}
    aria-label={`Replay the ${what} drawing`}
  >
    <ReplayIcon />
    Replay
  </Button>
)

/* ---------- Page ---------- */

const Guide = () => {
  useDocumentHead(
    'Guide | Kleros Curate',
    'How Kleros Curate works, and the skill that teaches it to AI agents: submitting in good faith and getting your deposit back, earning bounties by challenging, disputes and appeals, Stake Curate, launching a list and a glossary.',
  )
  const desktop = useMediaQuery(DESKTOP_QUERY)
  const reduced = useReducedMotion()
  const jump = useJump()
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>(
    'idle',
  )
  const [run, setRun] = useState(0)
  const panelRef = useRef<HTMLDivElement>(null)
  const panelInView = useInView(panelRef, 0.25)
  const [stakeRun, setStakeRun] = useState(0)
  const stakeRef = useRef<HTMLDivElement>(null)
  const stakeInView = useInView(stakeRef, 0.25)
  const launchHref = `/launch/${useDisplayedChainId()}`

  // A deep link (/guide#glossary) lands after the lazy route renders.
  useEffect(() => {
    const id = window.location.hash.slice(1)
    if (!id || !SECTIONS.some((section) => section.id === id)) return
    const frame = requestAnimationFrame(() =>
      document.querySelector(`#${id}`)?.scrollIntoView({ block: 'start' }),
    )
    return () => cancelAnimationFrame(frame)
  }, [])

  const copyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(AGENT_PROMPT)
      setCopyState('copied')
    } catch {
      setCopyState('failed')
    }
    window.setTimeout(() => setCopyState('idle'), COPIED_FOR_MS)
  }

  const toc = (variant: 'rail' | 'strip') => (
    <TableOfContents sections={SECTIONS} variant={variant} />
  )

  return (
    <Page>
      <Layout>
        {desktop && (
          <RailColumn style={{ ['--i' as string]: 3 }}>
            {toc('rail')}
          </RailColumn>
        )}

        <Doc>
          <Hero>
            <Title style={{ ['--i' as string]: 1 }}>
              Submit in good faith, get your deposit back.{' '}
              <em>Spot a mistake, earn the bounty.</em>
            </Title>
            <Lede style={{ ['--i' as string]: 2 }}>
              How Kleros Curate works: each step, what it costs, what comes back
              and what you can earn, as the public Kleros docs have it.
            </Lede>
            <AgentCallout style={{ ['--i' as string]: 3 }}>
              <AgentText>
                <strong>Give your AI agent the Kleros Curate skill</strong>
                <Small $muted>{SKILL_SUMMARY}</Small>
              </AgentText>
              <ButtonAnchor
                href="#agents"
                onClick={(event) => jump(event, 'agents')}
                $variant="secondary"
                $size="sm"
              >
                Get the skill
              </ButtonAnchor>
            </AgentCallout>
          </Hero>

          {!desktop && toc('strip')}

          <LifecyclePanel
            $featured
            ref={panelRef}
            as="section"
            id="lifecycle"
            aria-labelledby="lifecycle-title"
            tabIndex={-1}
            $padding="none"
            style={{ ['--i' as string]: 4 }}
          >
            <PanelTop>
              <div>
                <SectionTitle id="lifecycle-title">
                  {sectionLabel('lifecycle')}
                </SectionTitle>
                <Lead>A court only if someone objects.</Lead>
              </div>
              {!reduced && (
                <Replay
                  what="lifecycle"
                  onReplay={() => setRun((value) => value + 1)}
                />
              )}
            </PanelTop>
            <LifecycleSchematic
              play={panelInView}
              run={run}
              caption={
                <>
                  <Label $tone="faint">One request</Label>
                  <span>In a Standard list.</span>
                </>
              }
            />
            <Facts aria-label="In short">
              <div>
                <dt>
                  <Label $tone="faint">Deposit</Label>
                </dt>
                <dd>
                  <b>Back in full</b>
                  <span>
                    Base + arbitration cost, sent in one transaction; all of it
                    comes back when the entry follows the list’s policy.
                  </span>
                </dd>
              </div>
              <div>
                <dt>
                  <Label $tone="faint">Challenge period</Label>
                </dt>
                <dd>
                  <b>Set by each list</b>
                  <span>The time left shows wherever an entry appears.</span>
                </dd>
              </div>
              <div>
                <dt>
                  <Label $tone="faint">Bounty</Label>
                </dt>
                <dd>
                  <b>The other side’s deposit</b>
                  <span>
                    Jurors rule on the list’s policy; the winner takes both
                    deposits minus one arbitration cost.
                  </span>
                </dd>
              </div>
              <div>
                <dt>
                  <Label $tone="faint">Chains</Label>
                </dt>
                <dd>
                  <b>
                    <ChainLabel chainId={NETWORKS.ethereum} />
                    <ChainLabel chainId={NETWORKS.gnosis} />
                  </b>
                  <span>
                    Plus the Sepolia testnet. Paid in the chain’s currency: ETH
                    or xDAI.
                  </span>
                </dd>
              </div>
            </Facts>
          </LifecyclePanel>

          <GuideSection id="agents" lead="Same rules for agents">
            <Prose>Give your agent the skill and context below.</Prose>
            <PromptCard>
              <div>
                <Label $tone="faint">Prompt for your agent</Label>
                <code>{AGENT_PROMPT}</code>
              </div>
              <Button
                type="button"
                $variant="secondary"
                $size="sm"
                onClick={copyPrompt}
              >
                <CurateIcon
                  name={copyState === 'copied' ? 'check' : 'copy'}
                  size={14}
                />
                {copyState === 'copied'
                  ? 'Copied'
                  : copyState === 'failed'
                    ? 'Select and copy'
                    : 'Copy prompt'}
              </Button>
              <VisuallyHidden role="status">
                {copyState === 'copied'
                  ? 'Prompt copied'
                  : copyState === 'failed'
                    ? 'Copying failed; select the prompt and copy it'
                    : ''}
              </VisuallyHidden>
            </PromptCard>
            <FileRows>
              {AGENT_FILES.map((file) => (
                <FileRow
                  key={file.href}
                  href={file.href}
                  target="_blank"
                  rel="noreferrer"
                >
                  <span style={{ minWidth: 0 }}>
                    <strong>{file.name}</strong>
                    <Small $muted>{file.about}</Small>
                  </span>
                  <CurateIcon name="external" size={16} />
                </FileRow>
              ))}
            </FileRows>
          </GuideSection>

          <GuideSection id="statuses" lead="One dot, one label">
            <StatusLegend groups={LEGEND} />
          </GuideSection>

          <GuideSection
            id="submitting"
            lead="Follow the policy, get your deposit back"
          >
            <Steps steps={SUBMIT_STEPS} />
            <Costs
              label="What you send, and what comes back · Standard"
              rows={COSTS}
              note={COSTS_NOTE}
            />
            <Aside>
              Some lists also require a justification for removal requests.
            </Aside>
          </GuideSection>

          <GuideSection id="challenging" lead="Spot a mistake, earn the bounty">
            <Prose>
              In a Standard list anyone can challenge a request while its
              challenge period runs. If jurors agree, you get your deposit back
              plus the requester’s, minus one arbitration cost. In a Stake list
              you can challenge at any time, for the entry’s whole stake.{' '}
              <SeeLinks ids={['stake-curate']} />
            </Prose>
            <OpenNow />
            <Steps steps={CHALLENGE_STEPS} />
          </GuideSection>

          <GuideSection id="disputes" lead="Jurors rule, anyone can appeal">
            <Prose>
              A challenge opens a dispute in the Kleros court the list names.
              Its governor can change the court. In a Standard list the change
              applies to later requests; in a Stake list, to existing entries
              once a cooldown has passed.
            </Prose>
            <Steps steps={DISPUTE_STEPS} />
            <AppealWindow />
            <Prose $quiet>
              Funding costs the next round’s arbitration cost plus a stake the
              list sets for each side; several people can fund one side.
            </Prose>
          </GuideSection>

          <GuideSection id="rewards" lead="Being right pays">
            <Prose>
              There is no reward pool: every bounty is the other side’s deposit.
            </Prose>
            <OutcomeTable
              title="What happens to what you put in · Standard"
              roles={OUTCOMES}
            />
            <Prose $quiet>
              In a Standard list, appeal returns are claimed on the entry once
              the ruling is final. In a Stake list a Kleros bot sends them to
              backers.
            </Prose>
          </GuideSection>

          <GuideSection
            id="stake-curate"
            lead="A standing bounty on every entry"
          >
            <RolePair roles={STAKE_ROLES} />
            <StakePanel
              ref={stakeRef}
              $padding="none"
              role="group"
              aria-label="An entry’s life in a Stake Curate list"
            >
              <PanelTop>
                <Label $tone="faint">One entry, start to finish</Label>
                {!reduced && (
                  <Replay
                    what="Stake Curate"
                    onReplay={() => setStakeRun((value) => value + 1)}
                  />
                )}
              </PanelTop>
              <StakeSchematic
                play={stakeInView}
                run={stakeRun}
                caption={
                  <>
                    <Label $tone="faint">Who gets the stake</Label>
                    <span>Submitter: withdrawn or kept.</span>
                    <span>Challenger: removed.</span>
                  </>
                }
              />
            </StakePanel>
            <CompareTable
              caption="Standard Curate compared with Stake Curate"
              columns={['Standard Curate', 'Stake Curate']}
              rows={STAKE_COMPARE}
            />
            <Prose $quiet>
              {STAKE_EDGE_CASES} <SeeLinks ids={['disputes']} />
            </Prose>
          </GuideSection>

          <GuideSection id="launching" lead="Policy, schema, parameters">
            <Prose>
              Anyone can deploy a list on Standard Curate or on Stake Curate.
            </Prose>
            <DefinitionGrid label="What you decide" items={DECISIONS} />
            <Prose $quiet>
              A Stake list also sets its token and minimum stake, the challenge
              stake share, and its submission, reinclusion and withdrawing
              periods.
            </Prose>
            <Aside label={VERIFIED_LABEL}>
              Every new list starts as a Community list. Submit it to the Kleros
              list of lists on its chain (
              <Link to={listOfListsHref(NETWORKS.ethereum) ?? '/browse'}>
                Ethereum
              </Link>
              ,{' '}
              <Link to={listOfListsHref(NETWORKS.gnosis) ?? '/browse'}>
                Gnosis
              </Link>
              ): once it is registered there, it carries the{' '}
              <VerifiedBadge size={16} decorative /> {VERIFIED_LABEL} seal.
            </Aside>
            <Actions>
              <ButtonLink to={launchHref} $variant="primary">
                <CurateIcon name="factory" size={16} />
                Launch a list
              </ButtonLink>
            </Actions>
          </GuideSection>

          <GuideSection id="glossary" lead="Words used here">
            <DefinitionGrid items={GLOSSARY} />
          </GuideSection>

          <GuideSection id="sources" lead="Straight from the Kleros docs">
            <Prose>
              Mechanisms, not numbers: the app reads live values before every
              action.
            </Prose>
            <SourceGrid>
              {SOURCES.map((source) => (
                <li key={source.href}>
                  <External href={source.href}>{source.label}</External>
                </li>
              ))}
            </SourceGrid>
            <Actions style={{ marginTop: 8 }}>
              <ButtonLink to="/browse" $variant="primary">
                <CurateIcon name="registry" size={16} />
                Browse lists
              </ButtonLink>
              <ButtonLink to={launchHref} $variant="secondary">
                Launch a list
              </ButtonLink>
              <ButtonLink to="/" $variant="ghost">
                Dashboard
              </ButtonLink>
            </Actions>
          </GuideSection>
        </Doc>
      </Layout>
    </Page>
  )
}

export default Guide
