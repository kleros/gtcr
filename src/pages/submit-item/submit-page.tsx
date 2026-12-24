import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useAppKitState } from '@reown/appkit/react'
import styled, { createGlobalStyle } from 'styled-components'
import useStickyTop from 'hooks/use-sticky-top'
import { Link, useParams } from 'react-router-dom'
import { useFormik } from 'formik'
import { ItemTypes } from '@kleros/gtcr-encoder'
import useDocumentHead from 'hooks/use-document-head'
import ListingCriteriaLink from 'components/listing-criteria-link'
import { getArticleFor } from 'utils/string'
import { reveal } from 'components/curate/motion/reveal'
import { CurateIcon } from 'components/curate/icons'
import {
  ButtonLink,
  Label,
  Page,
  SkeletonBlock,
  Surface,
  VisuallyHidden,
} from 'components/curate/primitives'
import { useFileDropGuard } from 'components/file-drop'
import { ColumnField } from './fields'
import { EntryPreview } from './entry-preview'
import {
  ChainNote,
  ContractDifference,
  ContractNote,
  useAddressFacts,
  type AddressFacts,
} from './contract-note'
import { Notice } from 'components/curate/item-standard-notice'
import { useDuplicateEntry, type DuplicateCheck } from './duplicate-entry'
import { hasEntry } from './draft'
import { useSubmitDraft } from './use-submit-draft'
import {
  buildInitialValues,
  fieldPath,
  isRequired,
  missingRequired,
  normaliseValues,
  validateSubmission,
  type FactoryChecks,
  type SubmissionErrors,
  type SubmissionValues,
} from './form'
import { amountText, type Amount } from './amounts'
import {
  DepositPanel,
  type Outcome,
  type ReceiptPart,
  type WindowTerms,
} from './deposit-panel'
import { ConfirmAction, type ConfirmGate } from './confirm-action'
import type { SubmitHandler, SubmitPhase } from './use-submit-actions'

/*
 * The submit page, laid out like a checkout. On the left what is being asked:
 * the rule that decides whether the deposit comes back, with the policy
 * beside it, then one field per column of the list. On the right, kept in
 * view, what it comes to: the entry as the list will read it, the exact
 * amount, the list's window, what each outcome does to the money, and the
 * one action. Below 1000px the summary follows the form, and a bar at the
 * bottom carries the amount and the action. Every number comes from the
 * list's own contracts.
 */

export type { ConfirmGate }

/** Everything the panel prints, computed from the registry's data. */
export interface SubmitTerms {
  /** The big figure: the total (Standard) or the stake (Stake Curate). */
  headline?: Amount
  /** A second asset sent with it (Stake Curate's arbitration deposit). */
  extra?: { label: string; amount?: Amount }
  parts: ReceiptPart[]
  /** "51.6 xDAI", or "1000 PNK + 21.6 xDAI": repeated on the button. */
  amountText: string
  period?: WindowTerms
  outcomes: Outcome[]
}

/**
 * How a duplicate's status reads after "A token with the same address". A
 * pending request may be in its challenge period, challenged, or past it
 * and not yet executed: "still pending" is true of all three.
 */
const DUPLICATE_PHRASE: Record<string, string> = {
  Registered: 'is already on this list',
  ClearingRequested: 'is already on this list',
  RegistrationRequested: 'was already submitted and is still pending',
  Submitted: 'is already on this list',
  Reincluded: 'is already on this list',
  Disputed: 'is on this list, under a challenge',
}

/** Columns whose value a contract can be read at. */
const ADDRESS_TYPES = new Set<string>([
  ItemTypes.ADDRESS,
  ItemTypes.GTCR_ADDRESS,
  ItemTypes.RICH_ADDRESS,
])
/** Another address column than the one the entry is read by. */
const NONE: AddressFacts = { failed: false, retry: () => {} }

/** Where a field's value is typed; an upload has its button instead. */
const FIELD_CONTROLS = [
  'input:not([type="file"]):not(:disabled), textarea:not(:disabled)',
  'button:not(:disabled)',
]

const capitalizeFirst = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1)

/** "Name", "Name and Ticker", "Name, Ticker and Address". */
const joinLabels = (labels: string[]): string =>
  labels.length > 1
    ? `${labels.slice(0, -1).join(', ')} and ${labels[labels.length - 1]}`
    : (labels[0] ?? '')

export interface SubmitPageProps {
  registryPath: string
  registryTitle?: string
  itemName: string
  chainId?: number
  /**
   * What decides whether the deposit comes back, under the title, around the
   * link to the policy; a skeleton until every word is known.
   */
  lede?: (policy: React.ReactNode) => React.ReactNode
  columns?: Column[]
  initialValues?: unknown[]
  disabledFields?: boolean[]
  policyURI?: string | null
  terms: SubmitTerms
  /** Columns and deposit are known; until then the workspace is a skeleton. */
  ready: boolean
  gate: ConfirmGate
  phase: SubmitPhase
  submitting: boolean
  factoryChecks: FactoryChecks
  onSubmit: SubmitHandler
  /**
   * Warn when an entry with the same identifiers is already on the list
   * (Standard and Stake).
   */
  duplicateCheck?: DuplicateCheck
}

/* ---------- Layout ---------- */

const Layout = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) 400px;
  gap: 24px 36px;
  align-items: start;

  @media (max-width: 1180px) {
    grid-template-columns: minmax(0, 1fr) 360px;
    gap: 24px;
  }

  @media (max-width: 1000px) {
    grid-template-columns: 1fr;
  }
`

const Main = styled.div`
  display: flex;
  flex-direction: column;
  gap: 24px;
  min-width: 0;

  @media (max-width: 720px) {
    gap: 20px;
  }
`

const Aside = styled.aside`
  min-width: 0;

  /*
   * Sticky beside the form. --stick is set from the panel's height: under
   * the app bar when it fits, otherwise high enough that its bottom (the
   * action) stays in view.
   */
  @media (min-width: 1001px) {
    position: sticky;
    top: var(--stick, calc(var(--app-bar-height) + 20px));
  }
`

/**
 * Once the panel drops under the form, the sticky bar carries the action,
 * so the panel's copy hides.
 */
const DesktopAction = styled.div`
  @media (max-width: 1000px) {
    display: none;
  }
`

const CancelLink = styled(ButtonLink)`
  margin-top: 6px;

  @media (max-width: 1000px) {
    margin-top: 0;
  }
`

/* ---------- Header ---------- */

const Header = styled.header`
  display: flex;
  flex-direction: column;

  > * {
    ${reveal}
  }
`

/* The title names the list; this is the way back to it. */
const Back = styled(Link)`
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: var(--color-muted);
  font-size: var(--fs-small);
  line-height: 20px;
  text-decoration: none;
  transition: color var(--motion);

  svg {
    transform: rotate(180deg);
  }

  &:hover {
    color: var(--color-text);
  }
`

/* The list it goes to is half of what is being done, so the title says it,
   in the accent; its size leaves the first fields in the first screen. */
const Title = styled.h1`
  margin: 6px 0 0;
  color: var(--color-text);
  font-family: var(--font-display);
  font-size: clamp(28px, 1.6vw + 21px, 44px);
  line-height: 1.1;
  font-weight: 500;
  letter-spacing: -0.03em;
  overflow-wrap: anywhere;
  text-wrap: balance;

  em {
    color: var(--color-primary);
    font-style: normal;
  }
`

const Lede = styled.p`
  margin: 10px 0 0;
  max-width: 68ch;
  color: var(--color-muted);
  font-size: var(--fs-body-lg);
  line-height: 24px;
  text-wrap: pretty;
`

/** The lede's place while its words are read: as tall as they will be. */
const LedeSkeleton = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  height: 48px;
  margin-top: 10px;
  padding-top: 4px;

  @media (max-width: 720px) {
    height: 72px;
  }
`

/* ---------- Form panel ---------- */

const FormPanel = styled(Surface)`
  padding: 0;
  ${reveal}
`

const FormTop = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px 20px;
  padding: 16px 28px 14px;
  border-bottom: 1px solid var(--glass-border);

  @media (max-width: 720px) {
    padding: 14px 16px 12px;
  }
`

const Meter = styled.div`
  display: inline-flex;
  align-items: center;
  gap: 12px;
  color: var(--color-muted);
  font-size: var(--fs-small);
  line-height: var(--lh-small);
  font-variant-numeric: tabular-nums;

  b {
    color: var(--color-text);
    font-weight: 500;
  }
`

/** "Restored the tag you started", on its own line under the label. */
const DraftNote = styled.p`
  flex: 1 0 100%;
  margin: 0;
  color: var(--color-muted);
  font-size: var(--fs-small);
  line-height: var(--lh-small);
`

/** A quiet text action, like the review's Edit in the list factories. */
const ClearDraft = styled.button`
  margin: -4px 0;
  padding: 4px 8px;
  border: 0;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-primary);
  font-size: var(--fs-small);
  line-height: var(--lh-small);
  font-weight: 500;
  cursor: pointer;
  transition: background var(--motion);

  &:hover:not(:disabled) {
    background: var(--color-primary-soft);
  }

  /* While the entry is being sent: still legible, not pressable. */
  &:disabled {
    color: var(--color-muted);
    cursor: not-allowed;
  }
`

const Segments = styled.span`
  display: inline-flex;
  gap: 3px;
  width: clamp(72px, 10vw, 112px);

  i {
    flex: 1;
    height: 4px;
    border-radius: var(--radius-pill);
    background: color-mix(in srgb, var(--color-text) 12%, transparent);
    transition: background var(--motion);
  }

  i[data-on='true'] {
    background: var(--color-primary);
  }
`

const Fields = styled.div`
  display: flex;
  flex-direction: column;
  gap: 26px;
  padding: 22px 28px 30px;

  @media (max-width: 720px) {
    gap: 24px;
    padding: 18px 16px 24px;
  }
`

const PolicyLink = styled(ListingCriteriaLink)`
  color: var(--color-primary);
  font-weight: 500;
  text-decoration: none;

  &:hover {
    text-decoration: underline;
    text-underline-offset: 3px;
  }
`

/* ---------- Bar ---------- */

/*
 * Shown from the width where the panel drops under the form: the amount and
 * the action on one line, so that the form keeps the screen. The bottom
 * margin cancels the page's bottom padding so the bar ends flush with it.
 */
const StickyBar = styled.div`
  display: none;

  @media (max-width: 1000px) {
    position: sticky;
    bottom: 0;
    z-index: 3;
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 340px);
    align-items: center;
    gap: 0 24px;
    margin: 28px calc(-1 * var(--horizontal-padding)) -96px;
    padding: 12px var(--horizontal-padding)
      calc(12px + env(safe-area-inset-bottom));
    border-top: 1px solid var(--glass-border);
    background: var(--color-surface);

    /* What stops the button has the bar's whole width, under both. */
    > p {
      grid-column: 1 / -1;
      margin-top: 8px;
      text-align: right;
    }
  }

  @media (max-width: 720px) {
    grid-template-columns: auto minmax(0, 1fr);
    gap: 0 16px;
    margin: 20px calc(-1 * var(--horizontal-padding)) -64px;

    > p {
      text-align: center;
    }
  }

  /* The longest label keeps clear of the button's round ends. */
  @media (max-width: 359px) {
    gap: 0 12px;

    > button {
      padding: 0 10px;
      font-size: var(--fs-body);
    }
  }
`

/*
 * While the form shows, a field the browser scrolls into view (by Tab, or
 * to an error) clears the bar at the bottom, about 70px tall, as it clears
 * the app bar at the top.
 */
const ClearStickyBar = createGlobalStyle`
  @media (max-width: 1000px) {
    html {
      scroll-padding-bottom: 96px;
    }
  }
`

/** The label over the amount; two assets take a line each instead. */
const BarAmount = styled.div`
  display: flex;
  flex-direction: column;
  min-width: 0;

  strong {
    color: var(--color-text);
    font-family: var(--font-figure, var(--font-display));
    font-size: 18px;
    line-height: 24px;
    font-weight: 500;
    letter-spacing: -0.02em;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  strong + span {
    color: var(--color-muted);
    font-size: var(--fs-small);
    line-height: var(--lh-small);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
`

const RequiredMeter = ({
  total,
  filled,
}: {
  total: number
  filled: number
}) => (
  <Meter
    role="progressbar"
    aria-label="Required fields filled"
    aria-valuemin={0}
    aria-valuemax={total}
    aria-valuenow={filled}
    aria-valuetext={`${filled} of ${total} required fields filled`}
  >
    <span>
      <b>{filled}</b> of {total} required
    </span>
    <Segments aria-hidden>
      {Array.from({ length: total }, (_, index) => (
        <i key={index} data-on={index < filled} />
      ))}
    </Segments>
  </Meter>
)

/* ---------- Page ---------- */

type HeaderProps = Pick<
  SubmitPageProps,
  'registryPath' | 'registryTitle' | 'itemName' | 'lede' | 'policyURI'
>

const PageHeader = ({
  registryPath,
  registryTitle,
  itemName,
  lede,
  policyURI,
}: HeaderProps) => (
  <Header>
    <div style={{ ['--i' as string]: 0 }}>
      <Back to={registryPath}>
        <CurateIcon name="arrow" size={14} />
        Back to the list
      </Back>
    </div>
    <Title style={{ ['--i' as string]: 1 }}>
      {registryTitle ? (
        <>
          Submit {getArticleFor(itemName)} {itemName}
          {' to '}
          <em>{registryTitle}</em>
        </>
      ) : (
        <>
          <VisuallyHidden>Submit an entry</VisuallyHidden>
          <SkeletonBlock $height="1.1em" $width="7em" />
        </>
      )}
    </Title>
    {lede ? (
      <Lede style={{ ['--i' as string]: 2 }}>
        {lede(
          policyURI ? (
            <PolicyLink fileURI={policyURI}>listing policy</PolicyLink>
          ) : (
            'listing policy'
          ),
        )}
      </Lede>
    ) : (
      <LedeSkeleton>
        <SkeletonBlock $height="16px" $width="min(100%, 620px)" />
        <SkeletonBlock $height="16px" $width="min(80%, 420px)" />
      </LedeSkeleton>
    )}
  </Header>
)

const LoadingWorkspace = (props: HeaderProps) => (
  <Layout aria-busy>
    <Main>
      <PageHeader {...props} />
      <FormPanel>
        <FormTop>
          <SkeletonBlock $height="16px" $width="96px" />
          <SkeletonBlock $height="16px" $width="160px" />
        </FormTop>
        <Fields>
          {[0, 1, 2, 3].map((index) => (
            <div key={index}>
              <SkeletonBlock $height="16px" $width="28%" />
              <div style={{ height: 8 }} />
              <SkeletonBlock $height="14px" $width="56%" />
              <div style={{ height: 10 }} />
              <SkeletonBlock $height="44px" />
            </div>
          ))}
        </Fields>
      </FormPanel>
    </Main>
    <Aside>
      <Surface $padding="standard">
        <SkeletonBlock $height="44px" $width="62%" />
        <div style={{ height: 32 }} />
        <SkeletonBlock $height="44px" $width="44%" />
        <div style={{ height: 16 }} />
        <SkeletonBlock $height="92px" />
        <div style={{ height: 32 }} />
        <SkeletonBlock $height="188px" />
        <div style={{ height: 32 }} />
        <SkeletonBlock $height="46px" />
      </Surface>
    </Aside>
  </Layout>
)

const Workspace = ({
  columns,
  confirmLabel,
  ...props
}: SubmitPageProps & { columns: Column[]; confirmLabel: string }) => {
  const {
    initialValues,
    disabledFields,
    factoryChecks,
    onSubmit,
    gate,
    phase,
    submitting,
    terms,
    policyURI,
    itemName,
    registryPath,
    chainId,
    duplicateCheck,
  } = props
  const initial = useMemo(
    () => buildInitialValues(columns, initialValues),
    [columns, initialValues],
  )
  // What was typed here before, if this tab kept it (draft.ts): the form
  // opens with it.
  const draft = useSubmitDraft(registryPath, columns, initial)
  const asideRef = useStickyTop(20)
  const fieldsRef = useRef<HTMLDivElement>(null)
  /** What the last check of the form found. */
  const found = useRef<SubmissionErrors>({})
  const blocked = useRef(false)
  blocked.current = !!gate.blocker || submitting
  const formik = useFormik<SubmissionValues>({
    initialValues: draft.restored?.values ?? initial,
    // Validation runs the list-creator subgraph checks for GTCR address
    // columns, so it waits for blur and submit instead of every keystroke.
    validateOnChange: false,
    validate: async (values) => {
      found.current = await validateSubmission(columns, values, factoryChecks)
      return found.current
    },
    // Checking the form can take a request, and the wallet's side can change
    // meanwhile: whether it may be sent is asked again when it is.
    onSubmit: (values, helpers) => {
      if (blocked.current) return undefined
      return onSubmit(
        normaliseValues(columns, values),
        columns,
        // Called once the entry is on chain: its draft goes too.
        (nextState) => {
          draft.sent()
          helpers.resetForm(nextState)
        },
        // The uploads are stored back under their column's label.
        (label, value, shouldValidate) =>
          helpers.setFieldValue(fieldPath(label), value, shouldValidate),
      )
    },
  })
  const { keep: keepDraft } = draft
  useEffect(
    () => keepDraft(formik.values, phase),
    [formik.values, keepDraft, phase],
  )
  const entered = hasEntry(columns, formik.values, initial)
  // A form that opened with the draft says so until it is cleared or
  // emptied: text typed after that is not the restored draft.
  const [draftNoted, setDraftNoted] = useState(!!draft.restored)
  if (draftNoted && !entered) setDraftNoted(false)
  // A file is not kept: until one is picked again, the note asks for it.
  const filesToPick = !!draft.restored?.files.some(
    (label) => !(formik.values[label] instanceof File),
  )
  /** Takes the reader to a field: its label in view, its control in focus. */
  const goToField = (index: number) => {
    const field =
      fieldsRef.current?.querySelectorAll<HTMLElement>('[data-field]')[index]
    field?.scrollIntoView?.({ block: 'nearest' })
    const [control] = FIELD_CONTROLS.flatMap(
      (selector) => field?.querySelector<HTMLElement>(selector) ?? [],
    )
    control?.focus()
  }
  const clearForm = () => {
    draft.discard()
    formik.resetForm({ values: initial })
    setDraftNoted(false)
    // The note's button goes with it: focus moves to the first field.
    goToField(0)
  }

  const requiredColumns = columns.filter((column) => isRequired(column))
  const missing = missingRequired(columns, formik.values)
  // The indexers keep the identifier columns, in order, as key0…key4: an
  // entry with the same value in each is a duplicate. Values are compared
  // as they would be sent.
  const identifiers = columns.filter((column) => column.isIdentifier)
  const keyColumn = identifiers[0]
  const sent = normaliseValues(columns, formik.values)
  const duplicate = useDuplicateEntry({
    // A switch holds a value from the start ("false"), which tells no entry
    // apart: it is not looked up.
    check: keyColumn?.type === ItemTypes.BOOLEAN ? undefined : duplicateCheck,
    chainId,
    values: identifiers.map((column) => {
      const value = sent[column.label]
      return typeof value === 'string' ? value : null
    }),
  })
  // What the typed address answers on its own network, and the values the
  // form may take from it when asked to.
  const address = useAddressFacts(columns, sent, chainId)
  const fill = (values: Record<string, string>) =>
    void formik.setValues({ ...formik.values, ...values }, true)
  const highlighted = columns.some(
    (column) => formik.errors[column.label] && formik.touched[column.label],
  )
  const formBlocker =
    missing > 0
      ? `Fill in ${missing} required field${missing === 1 ? '' : 's'} to submit`
      : highlighted
        ? 'Fix the highlighted fields to submit'
        : ''

  /*
   * The button and Enter in a field both come here, unless the wallet's side
   * still blocks the entry. A form with something missing or wrong says so
   * at every such field (formik shows them all on submit) and goes to the
   * first of them.
   */
  const confirming = useRef(false)
  const confirm = async () => {
    // One press sends one entry, also while the form is still being checked.
    if (blocked.current || confirming.current) return
    confirming.current = true
    try {
      await formik.submitForm()
      const first = columns.findIndex(({ label }) => found.current[label])
      if (first >= 0) goToField(first)
    } catch (err) {
      console.error('Error validating the submission:', err)
    } finally {
      confirming.current = false
    }
  }

  // The draft keeps what was typed through a reload or a trip elsewhere in
  // the app, but never a picked file, and it ends with the tab: so while
  // anything is entered, leaving the site and Cancel still ask first. Never
  // while a submission runs, so nothing holds up the redirect to the new
  // entry. Measured from the page's own starting values, so a restored
  // draft counts as entered.
  const unsaved = entered && !submitting
  // A wallet step on a phone opens the wallet app by navigating this tab
  // (WalletConnect): not leaving, and a prompt there would stop it. Read
  // through a ref, so a deep link fired before React re-renders is covered.
  const { open: walletModalOpen } = useAppKitState()
  const walletStep = useRef(false)
  walletStep.current = walletModalOpen || !!gate.fix?.loading
  useEffect(() => {
    if (!unsaved) return undefined
    const warn = (event: BeforeUnloadEvent) => {
      if (walletStep.current) return
      event.preventDefault()
      // Older browsers only ask when a return value is set.
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [unsaved])
  const confirmLeave = (event: React.MouseEvent) => {
    // Opened in another tab or window, the list leaves this page as it is.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    if (
      unsaved &&
      !window.confirm('Leave this page? What you entered will be lost.')
    ) {
      event.preventDefault()
      return
    }
    // Leaving on purpose lets the draft go with it.
    draft.discard()
  }

  // A file dropped just outside a drop zone would make the browser open it
  // in place of the page. Held here as well as by the zones themselves, so
  // a list with no image or file column is covered too.
  useFileDropGuard()

  const action = {
    gate,
    submitting,
    phase,
    itemName,
    confirmLabel,
    onConfirm: () => void confirm(),
  }

  const policy = policyURI ? (
    <>
      Read the <PolicyLink fileURI={policyURI}>listing policy</PolicyLink>{' '}
      before you submit.
    </>
  ) : undefined

  return (
    <>
      <Layout>
        <Main>
          <PageHeader {...props} />
          <FormPanel style={{ ['--i' as string]: 3 }}>
            <form
              id="submit-item-form"
              noValidate
              aria-busy={submitting}
              onSubmit={(event) => {
                event.preventDefault()
                void confirm()
              }}
            >
              <FormTop>
                <Label>Your {itemName}</Label>
                {requiredColumns.length > 0 && (
                  <RequiredMeter
                    total={requiredColumns.length}
                    filled={requiredColumns.length - missing}
                  />
                )}
                {draftNoted && (
                  <DraftNote>
                    {filesToPick
                      ? `Restored the ${itemName} you started; choose its files again.`
                      : `Restored the ${itemName} you started.`}{' '}
                    <ClearDraft
                      type="button"
                      disabled={submitting}
                      onClick={clearForm}
                    >
                      Clear form
                    </ClearDraft>
                  </DraftNote>
                )}
              </FormTop>
              <Fields ref={fieldsRef}>
                {columns.map((column, index) => (
                  <ColumnField
                    key={column.label}
                    column={column}
                    value={formik.values[column.label]}
                    error={formik.errors[column.label]}
                    showError={!!formik.touched[column.label]}
                    disabled={submitting || !!disabledFields?.[index]}
                    submitting={submitting}
                    onChange={(value) =>
                      formik.setFieldValue(fieldPath(column.label), value)
                    }
                    onBlur={() =>
                      formik.setFieldTouched(fieldPath(column.label), true)
                    }
                    onCommit={(value) => {
                      formik.setFieldTouched(
                        fieldPath(column.label),
                        true,
                        false,
                      )
                      formik.setFieldValue(fieldPath(column.label), value, true)
                    }}
                    notes={
                      <>
                        {ADDRESS_TYPES.has(column.type) && (
                          <ContractNote
                            columns={columns}
                            values={sent}
                            address={column === address.column ? address : NONE}
                            disabled={submitting}
                            onFill={fill}
                          />
                        )}
                        <ChainNote column={column} values={sent} />
                        {formik.touched[column.label] && (
                          <ContractDifference
                            column={column}
                            columns={columns}
                            values={sent}
                            facts={address.facts}
                            disabled={submitting}
                            onFill={fill}
                          />
                        )}
                        {column === keyColumn && duplicate && (
                          <Notice tone="contested" role="status">
                            {`${capitalizeFirst(getArticleFor(itemName))} ${itemName} with the same ${
                              duplicate.allMatch
                                ? joinLabels(
                                    identifiers.map(({ label }) => label),
                                  )
                                : column.label
                            } ${DUPLICATE_PHRASE[duplicate.status] ?? 'is already on this list'}: `}
                            {/* In a new tab: the form stays as it is, picked
                                files included (its draft keeps only text). */}
                            <a
                              href={`${registryPath}/${duplicate.itemID}`}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              open it
                            </a>
                            {duplicate.allMatch
                              ? '. Most lists reject duplicates, so a second one is likely to be challenged and lose its deposit.'
                              : '. The listing policy says whether there can be another.'}
                          </Notice>
                        )}
                      </>
                    }
                  />
                ))}
              </Fields>
            </form>
          </FormPanel>
        </Main>

        <Aside ref={asideRef}>
          <DepositPanel
            chainId={chainId}
            preview={
              <EntryPreview
                columns={columns}
                values={formik.values}
                itemName={itemName}
              />
            }
            headline={terms.headline}
            extra={terms.extra}
            parts={terms.parts}
            period={terms.period}
            outcomes={terms.outcomes}
            policy={policy}
            action={
              <>
                <DesktopAction>
                  <ConfirmAction
                    {...action}
                    formBlocker={formBlocker}
                    amountText={terms.amountText}
                  />
                </DesktopAction>
                <CancelLink
                  to={registryPath}
                  $variant="ghost"
                  $size="sm"
                  $block
                  onClick={confirmLeave}
                >
                  Cancel
                </CancelLink>
              </>
            }
          />
        </Aside>
      </Layout>

      <ClearStickyBar />
      <StickyBar>
        <BarAmount>
          {!terms.extra && <Label>You send now</Label>}
          <strong>{amountText(terms.headline)}</strong>
          {terms.extra && <span>+ {amountText(terms.extra.amount)}</span>}
        </BarAmount>
        <ConfirmAction {...action} />
      </StickyBar>
    </>
  )
}

export const SubmitPage = (props: SubmitPageProps) => {
  const { registryTitle, itemName, ready, columns } = props
  const article = getArticleFor(itemName)
  const confirmLabel = `Submit ${article} ${itemName}`
  useDocumentHead(
    registryTitle
      ? `Submit ${article} ${itemName} · ${registryTitle} | Kleros Curate`
      : `Submit ${article} ${itemName} | Kleros Curate`,
  )

  return (
    <Page>
      {ready && columns ? (
        <Workspace {...props} columns={columns} confirmLabel={confirmLabel} />
      ) : (
        <LoadingWorkspace {...props} />
      )}
    </Page>
  )
}

/**
 * The page's skeleton while the registry kind, its providers or its data
 * load: the same layout, so nothing jumps when the form arrives.
 */
export const SubmitPageSkeleton = () => {
  const { chainId, tcrAddress } = useParams<{
    chainId: string
    tcrAddress: string
  }>()
  useDocumentHead('Submit an entry | Kleros Curate')
  return (
    <Page>
      <LoadingWorkspace
        registryPath={`/tcr/${chainId}/${tcrAddress}`}
        itemName="item"
      />
    </Page>
  )
}

export default SubmitPage
