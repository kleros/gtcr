import React, {
  useCallback,
  useState,
  useEffect,
  useContext,
  useMemo,
} from 'react'
import { ethers, type BigNumber } from 'ethers'
import styled from 'styled-components'
import { useParams, Link, useLocation } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { abi as _IArbitrator } from '@kleros/erc-792/build/contracts/IArbitrator.json'
import useUrlChainId from 'hooks/use-url-chain-id'
import useDocumentHead from 'hooks/use-document-head'
import useNow from 'hooks/use-now'
import { useWeb3Context } from 'hooks/use-web3-context'
import useNativeCurrency from 'hooks/native-currency'
import { useEthersProvider } from 'hooks/ethers-adapters'
import useTcrMetaEvidence from 'hooks/use-tcr-meta-evidence'
import ErrorPage from '../error-page'
import {
  ENTRY_LINK_TIP,
  ENTRY_LOAD_FAILED,
  LIST_FILE_FAILED,
  ENTRY_INDEXING_MESSAGE,
  ENTRY_INDEXING_TITLE,
  ENTRY_MISSING_TIP,
  justSubmitted,
  missingEntryPollMs,
} from '../error-page/copy'
import RequestTimelines, {
  type TimelineRequest,
} from 'components/request-timelines'
import PolicyUpdatedBadge from 'components/policy-updated-badge'
import { StandardTCRViewContext } from 'contexts/standard-tcr-view-context'
import { WalletContext } from 'contexts/wallet-context'
import { useGraphqlBatcher } from 'contexts/graphql-batcher'
import { capitalizeFirstLetter } from 'utils/string'
import { STANDARD_ITEM_DETAILS_QUERY } from 'utils/graphql'
import {
  CONTRACT_STATUS,
  STATUS_CODE,
  hasPendingRequest,
  itemToStatusCode,
} from 'utils/item-status'
import { STALE_TIME } from 'consts'
import { isKlerosArbitrator } from 'config/tcr-addresses'
import { parseIpfs } from 'utils/ipfs-parse'
import { type ItemFile, sanitizeItemFile } from 'utils/item-file-guard'
import { unnamedTitle } from 'utils/page-title'
import { truncateAtWord } from 'utils/truncate-at-word'
import { Page, SkeletonBlock } from 'components/curate/primitives'
import {
  EntryStatus,
  standardEntryStatus,
} from 'components/curate/entry-status'
import { Explainer } from 'components/curate/explainer'
import { EvidenceClosed } from 'components/inline-evidence-composer'
import { reveal } from 'components/curate/motion/reveal'
import {
  FieldValue,
  hasValue,
  titleField,
  type EntryField,
} from 'components/curate/item-standard-fields'
import ItemStatusCard from './item-status-card'
import { ItemSubmissionPanel } from 'components/curate/item-submission-panel'
import {
  ClockSkeleton,
  EntryCrumbs,
  Hero,
  HeroAction,
  HeroAside,
  HeroFields,
  HeroLeft,
  HeroMain,
  HeroPicture,
  HeroPolicy,
  HeroPolicyButton,
  HeroSide,
  StatusRow,
  Title,
  titleSize,
} from 'components/curate/item-hero'
import { HeroFacts } from 'components/curate/item-hero-facts'
import { EntryChecksSection } from 'components/curate/entry-checks'
import {
  ImagePlate,
  heroPicture,
  useHeroPictureSide,
} from 'components/curate/item-media-band'
import {
  formatAmount,
  formatEther,
  groupThousands,
} from 'components/curate/item-standard-format'
import SeerExtraDetails from 'components/custom-registries/seer/seer-item-details'
import { isSeerRegistry } from 'components/custom-registries/seer/is-seer-registry'
import {
  ChallengeReason,
  challengeReason,
} from 'components/curate/challenge-reason'
import { DisputeCasePanel } from 'components/curate/dispute-case-panel'
import {
  DisputeRecordPanel,
  type DisputeRecord,
} from 'components/curate/dispute-record-panel'
import {
  AppealWindowPanel,
  StandardAppealFunding,
} from 'pages/standard-item-details/appeal-funding'
import { Notice } from 'components/curate/item-standard-notice'
import { partyAppealNotice } from './party-notice'
import {
  caseState,
  courtLink,
  fundedAlone,
  requestFacts,
  rulingShort,
  type StandardRequest,
} from './request-facts'
import { linkedListAddress, linkedListField } from './linked-list'
import { rulingChoiceOf } from 'utils/ruling-titles'

/*
 * Standard Curate item page, one layout in every state. Where the entry
 * sits, then the hero (components/curate/item-hero.tsx): on the left the
 * entry's name, its status with when and by whom, every field it has and
 * what could be checked about it; on the right the page's one clock (the
 * challenge window, the appeal period, the court period, or the date it
 * settled), the one thing to do now with its amount, and the policy it is
 * judged by. While a case is live, one full-width panel holds it: where it
 * stands, its periods, its appeal funding while an appeal is open, its jury
 * and its actions. Then the history, across the page. At 1000px and below
 * the fixed bottom bar carries the action. A case the court has already
 * decided is not live: it sits quietly at the top of the history column as
 * a record of what the jurors did. Every figure comes from the indexer, the
 * list contract and the clock.
 */

/* A party's word during an appeal, under the status line (party-notice.ts). */
const PartyNoticeRow = styled.div`
  max-width: 560px;
  margin-top: 6px;
`

/* Full width under the hero: a live case is one region of the page, never
   a card in the rail. */
const CaseRegion = styled.div`
  margin-top: 24px;
  ${reveal}
`

/* The history across the page. It had a right-hand rail for the appeal
   funding while an appeal was open; that funding is a band of the live case
   panel now (the appeal funding review's option B), so on a Standard entry
   nothing sits beside the history in any state. */
const Columns = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 24px;
  margin-top: 24px;

  @media (max-width: 1000px) {
    flex-direction: column;
    align-items: stretch;
  }
`

const Main = styled.div`
  display: flex;
  flex: 1 1 0;
  flex-direction: column;
  gap: 24px;
  min-width: 0;

  > * {
    ${reveal}
  }

  > :nth-child(1) {
    --i: 3;
  }

  > :nth-child(2) {
    --i: 4;
  }

  > :nth-child(3) {
    --i: 5;
  }

  > :nth-child(4) {
    --i: 6;
  }

  > :nth-child(5) {
    --i: 7;
  }
`

interface ItemDetailsProps {
  itemID: string
  search?: string
}

const ItemDetails = ({ itemID, search }: ItemDetailsProps) => {
  const { tcrAddress } = useParams()
  const chainId = useUrlChainId()
  const library = useEthersProvider({
    chainId: chainId ?? undefined,
  })
  const [ipfsItemData, setIpfsItemData] = useState<ItemFile | undefined>()
  const timestamp = useContext(WalletContext)?.timestamp
  // The hero's slot for the action card, which renders itself into it.
  const [actionSlot, setActionSlot] = useState<HTMLDivElement | null>(null)
  const nativeCurrency = useNativeCurrency()
  const [modalOpen, setModalOpen] = useState<boolean | undefined>()
  // The side the case panel's funding band opened the appeal dialog on (a
  // button per side); none when the hero's Contribute fees opened it, which
  // lets the dialog ask. It goes with the dialog, so every opening after a
  // close starts afresh.
  const [fundingSide, setFundingSide] = useState<number>()
  const setDialogOpen = useCallback((open: boolean) => {
    setModalOpen(open)
    if (!open) setFundingSide(undefined)
  }, [])
  const fundSide = useCallback((party: number) => {
    setFundingSide(party)
    setModalOpen(true)
  }, [])
  const tcrViewContext = useContext(StandardTCRViewContext)
  const tcrError = tcrViewContext?.tcrError
  const metaEvidence = tcrViewContext?.metaEvidence
  const challengePeriodDuration = tcrViewContext?.challengePeriodDuration
  const now = useNow()
  const { account } = useWeb3Context()

  // Opened right after submitting it (submit-item): a missing entry is
  // still being indexed, not absent.
  const location = useLocation()
  const recentlySubmitted = justSubmitted(location.state)
  // subgraph item entities have id "<itemID>@<listaddress>"
  const compoundId = `${itemID}@${tcrAddress?.toLowerCase()}`
  const { graphqlBatcher } = useGraphqlBatcher()
  const detailsViewQuery = useQuery({
    queryKey: ['standardItemDetails', compoundId],
    queryFn: () =>
      graphqlBatcher.fetch({
        id: crypto.randomUUID(),
        document: STANDARD_ITEM_DETAILS_QUERY,
        variables: { id: compoundId },
        chainId: chainId!,
      }),
    enabled: !!chainId,
    staleTime: STALE_TIME,
    // An entry sent a moment ago can take a while to reach the indexer:
    // keep looking for a while before settling on "not found".
    refetchInterval: (query) =>
      query.state.status === 'success' && !query.state.data?.litem
        ? missingEntryPollMs(query.state.dataUpdateCount, recentlySubmitted)
        : false,
  })

  const item = useMemo(
    () =>
      detailsViewQuery.isLoading ? undefined : detailsViewQuery.data?.litem,
    [detailsViewQuery.isLoading, detailsViewQuery.data],
  )
  // A failed read and a missing entry each get their own page; neither is
  // left as a loading skeleton.
  const itemLoadFailed = detailsViewQuery.isError && !detailsViewQuery.data
  const itemMissing =
    detailsViewQuery.isSuccess && !detailsViewQuery.data?.litem

  // Scout-style fire-and-forget IPFS background fetch. Only runs when the
  // subgraph didn't index props (indexer hit IPFS failure). Never blocks
  // rendering: the unavailable warning shows immediately and is silently
  // upgraded to real fields if/when the fetch resolves.
  const subgraphPropsMissing =
    !!item && (!item.props || item.props.length === 0)

  useEffect(() => {
    if (!item || !subgraphPropsMissing || ipfsItemData) return
    let cancelled = false
    const controller = new AbortController()
    void (async () => {
      try {
        const r = await fetch(parseIpfs(item.data), {
          signal: controller.signal,
        })
        if (!r.ok) return
        const data = sanitizeItemFile(await r.json())
        if (data && !cancelled) setIpfsItemData(data)
      } catch (err) {
        if (cancelled) return
        console.error('Could not get ipfs file', err)
      }
    })()
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [item, subgraphPropsMissing, ipfsItemData])

  const decodedItem = useMemo(() => {
    if (!item) return undefined
    // The fields card offers the reward withdrawal once the latest request
    // is resolved; the entry says whether it is.
    const resolved = !!item.requests?.[0]?.resolved

    // Happy path: subgraph already decoded the item into props. Derive columns
    // from props directly so the fields card does not have to wait for the
    // metaEvidence IPFS fetch (which also hits the CDN and can lag).
    if (item.props && item.props.length > 0) {
      type ItemProp = {
        label: string
        value: unknown
        type: string
        description?: string
        isIdentifier?: boolean
      }
      return {
        ...item,
        resolved,
        errors: [],
        columns: item.props.map((p: ItemProp) => ({
          label: p.label,
          type: p.type,
          description: p.description,
          isIdentifier: p.isIdentifier,
        })),
        decodedData: item.props.map((p: ItemProp) => p.value),
      }
    }

    // Props missing from subgraph. If the background IPFS fetch succeeded,
    // show fields; otherwise show the "unavailable" warning immediately so the
    // user isn't stuck behind a hanging gateway.
    if (ipfsItemData && metaEvidence) {
      const columns = metaEvidence.metadata?.columns ?? []
      return {
        ...item,
        resolved,
        errors: [],
        columns,
        decodedData: columns.map(
          (c: { label: string }) => ipfsItemData.values[c.label] ?? null,
        ),
      }
    }

    return {
      ...item,
      resolved,
      errors: [`IPFS data unavailable for this item (${item.data}).`],
      columns: metaEvidence?.metadata?.columns ?? [],
      decodedData: [],
    }
  }, [item, metaEvidence, ipfsItemData])

  const { metadata } = metaEvidence || {}
  const { decodedData } = decodedItem || {}
  const { tcrTitle, itemName } = metadata || {}

  const view = useMemo(
    () => standardEntryStatus(item, timestamp, challengePeriodDuration),
    [item, timestamp, challengePeriodDuration],
  )

  const fields = useMemo<EntryField[]>(
    () =>
      decodedItem
        ? decodedItem.columns.map((column: Column, index: number) => ({
            ...column,
            value: decodedItem.decodedData?.[index],
          }))
        : [],
    [decodedItem],
  )
  // A list of lists' entry leads with the list it names: the field its
  // registry block and its seal read, not whichever identifier comes first
  // in the entry's own file.
  const primaryField = useMemo(
    () =>
      (metadata?.isTCRofTCRs
        ? linkedListField(fields, metadata.columns)
        : undefined) ?? titleField(fields),
    [fields, metadata],
  )
  // The entry's one picture; none when it has none, or several (those stay
  // in the full details' band). On the left beside the fields, or under the
  // facts where the hero is one column.
  const picture = useMemo(() => heroPicture(fields), [fields])
  const pictureSide = useHeroPictureSide(!!picture)
  const capitalizeFirst = (s: string | undefined) =>
    s ? s.charAt(0).toUpperCase() + s.slice(1) : ''

  // If this is a TCR in a TCR of TCRs, fetch its metadata via cached hook:
  // the list its field labelled like the list's GTCR address column names,
  // the one the seal reads, never just the file's first field.
  const itemAddress = metadata?.isTCRofTCRs
    ? linkedListAddress(fields, metadata.columns)
    : undefined
  const itemMetaQuery = useTcrMetaEvidence(itemAddress, chainId ?? undefined)
  // The tab names the entry itself as its heading does: an entry of a list
  // of lists by the list it points to, once that list's file is in.
  const linkedTitle =
    itemMetaQuery.data?.metadata?.tcrTitle ||
    itemMetaQuery.data?.metadata?.title
  const seoName =
    linkedTitle ||
    (primaryField && hasValue(primaryField)
      ? String(primaryField.value)
      : capitalizeFirst(itemName) || 'Entry')
  const fullSeoTitle =
    decodedItem && metadata
      ? `${seoName} · ${tcrTitle} | Kleros Curate`
      : unnamedTitle('Entry', itemID)
  const truncatedSeoTitle = truncateAtWord(fullSeoTitle, 160)

  const fullSeoMetaDescription =
    decodedItem && metadata && view && (decodedData?.length ?? 0) > 0
      ? `${decodedData.join(' ')} · ${view.label} on ${
          metadata.tcrTitle
        } in Kleros Curate`
      : 'View entry details on Kleros Curate.'
  const truncatedSeoMetaDescription = truncateAtWord(
    fullSeoMetaDescription,
    160,
  )

  const itemMetaEvidence = useMemo(() => {
    if (itemMetaQuery.error) return { error: itemMetaQuery.error }
    if (itemMetaQuery.data) return { file: itemMetaQuery.data }
    return undefined
  }, [itemMetaQuery.data, itemMetaQuery.error])

  // Fields render as soon as the subgraph responds. Neither metaEvidence nor
  // the background IPFS fetch blocks the card: if props are missing, the card
  // shows the "unavailable" warning immediately and silently upgrades if IPFS
  // ever resolves.
  const loading = !item

  // Check if there is some action on the URL and, if so, run it.
  useEffect(() => {
    if (loading) return

    const action = new URLSearchParams(search).get('action')
    if (!action) return
    // Review's "Challenge" names its dialog. By the time the link is followed,
    // reloaded or shared the entry can be registered, and the dialog it has
    // then asks for a deposit to remove it.
    if (action === 'challenge' && !item?.status?.endsWith('Requested')) return

    setModalOpen(true)
  }, [loading, search, item?.status])

  // The court's appeal fee for the latest request's dispute, for the
  // crowdfunding card and dialog. It applies only while the dispute is open;
  // an entry added directly by the list's relayer has no request at all.
  // The key holds the dispute and its round count, so an appeal that opens a
  // new round reads the new fee; a failed read is retried, and the dialog
  // offers another try instead of loading forever.
  const latestRequest = item?.requests?.[0] as StandardRequest | undefined
  const appealCostApplies =
    !!library && !!latestRequest?.disputed && !latestRequest.resolved
  const appealCostQuery = useQuery({
    queryKey: [
      'appealCost',
      chainId,
      latestRequest?.arbitrator,
      latestRequest?.disputeID,
      latestRequest?.arbitratorExtraData,
      latestRequest?.rounds?.length,
    ],
    queryFn: async (): Promise<BigNumber> => {
      const arbitrator = new ethers.Contract(
        latestRequest!.arbitrator,
        _IArbitrator,
        library,
      )
      return arbitrator.appealCost(
        latestRequest!.disputeID,
        latestRequest!.arbitratorExtraData,
      )
    },
    enabled: appealCostApplies,
  })
  const appealCost = appealCostApplies ? appealCostQuery.data : undefined
  const appealCostFailed =
    appealCostApplies && appealCostQuery.isError && !appealCostQuery.isFetching

  // An error page names itself in the head (and keeps a 404 out of search
  // engines), but this page's effect runs after its child's: while one is
  // shown, the entry leaves the head alone.
  const showsErrorPage =
    !tcrAddress || !itemID || !!tcrError || itemLoadFailed || itemMissing
  useDocumentHead(
    showsErrorPage ? undefined : truncatedSeoTitle,
    showsErrorPage ? undefined : truncatedSeoMetaDescription,
  )

  // The list's file did not load: said, with a retry and the way back,
  // instead of a dead end.
  if (tcrAddress && itemID && tcrViewContext?.metaEvidenceFailed)
    return (
      <ErrorPage
        code="Error"
        title="This entry did not load"
        message={LIST_FILE_FAILED}
        onRetry={() => void tcrViewContext.retryMetaEvidence()}
        home={{
          to: `/tcr/${chainId}/${tcrAddress}`,
          label: 'Back to the list',
        }}
      />
    )

  if (!tcrAddress || !itemID || tcrError)
    return (
      <ErrorPage
        code="400"
        message={
          typeof tcrError === 'string'
            ? tcrError
            : 'This entry could not be found.'
        }
        tip={ENTRY_LINK_TIP}
      />
    )

  if (itemLoadFailed)
    return (
      <ErrorPage
        code="Error"
        title="This entry did not load"
        message={ENTRY_LOAD_FAILED}
        onRetry={() => detailsViewQuery.refetch()}
        home={{
          to: `/tcr/${chainId}/${tcrAddress}`,
          label: 'Back to the list',
        }}
      />
    )

  if (itemMissing && recentlySubmitted)
    return (
      <ErrorPage
        code="Indexing"
        tone="window"
        title={ENTRY_INDEXING_TITLE}
        message={ENTRY_INDEXING_MESSAGE}
        home={{
          to: `/tcr/${chainId}/${tcrAddress}`,
          label: 'Back to the list',
        }}
      />
    )

  if (itemMissing)
    return (
      <ErrorPage
        code="404"
        title="Entry not found"
        message="This list has no entry with this ID."
        tip={ENTRY_MISSING_TIP}
        home={{
          to: `/tcr/${chainId}/${tcrAddress}`,
          label: 'Back to the list',
        }}
      />
    )

  const entryName = itemName ? capitalizeFirstLetter(itemName) : 'Entry'
  const registryHref = `/tcr/${chainId}/${tcrAddress}`
  const request = item?.requests?.[0] as StandardRequest | undefined
  const statusCode =
    item && timestamp && challengePeriodDuration
      ? itemToStatusCode(item, timestamp, challengePeriodDuration)
      : undefined
  const facts =
    item && request && statusCode !== undefined && challengePeriodDuration
      ? requestFacts({
          item,
          request,
          statusCode,
          challengePeriodDuration,
          chainId,
        })
      : undefined
  // Where the case stands in the page's own words, for the case panel: the
  // court names the period, the page knows what it means for this entry.
  const caseWords =
    item && request && facts && statusCode !== undefined
      ? caseState(request, facts, statusCode)
      : undefined
  // What the connected wallet, if it is a party, has to do in an appeal.
  const partyNotice = partyAppealNotice({
    account,
    request,
    facts,
    statusCode,
    now,
  })
  // The contracts take evidence only while the latest request is open.
  const canAddEvidence = !!item && hasPendingRequest(item.status)
  /*
   * The cases the court has already decided, newest first as the history
   * numbers them. An appeal being funded is not over — money is being
   * raised in the case panel's funding band — so only a request whose
   * ruling already stands, or one long resolved, is a record.
   *
   * A request has a case because it was disputed, never because its case
   * number is not zero: the arbitrator numbers its first dispute 0
   * (request-facts.ts), and that case is as real as any other.
   */
  const decidedDisputes: DisputeRecord[] = (
    (item?.requests ?? []) as StandardRequest[]
  )
    .filter(
      (past, index) =>
        !!past.disputed &&
        (!!past.resolved ||
          (index === 0 && caseWords?.awaitingCourt === false)),
    )
    .map((past, index) => {
      const requesterName =
        past.requestType === CONTRACT_STATUS.REGISTRATION_REQUESTED
          ? 'submitter'
          : 'requester'
      const court = courtLink(chainId, past.arbitrator, past.disputeID)
      // The appeal period over with one side alone funded: rule() gives
      // that side the case whatever the jurors ruled, as the hero says.
      const alone =
        index === 0 &&
        !past.resolved &&
        statusCode === STATUS_CODE.WAITING_ARBITRATOR
          ? fundedAlone(past, requesterName)
          : undefined
      const decided = past.resolved
        ? (past.disputeOutcome ?? past.rounds?.[0]?.ruling)
        : past.rounds?.[0]?.ruling
      return {
        disputeID: String(past.disputeID),
        arbitrator: past.arbitrator,
        requesterName,
        // Once resolved the outcome can differ from the jurors' last
        // ruling: a side that alone funded the last appeal wins. Until
        // then the request still records 'None', which would read as
        // "Refused to rule", so before that only the jurors' own ruling
        // can be shown — as caseState reads it, so the hero and the
        // record never give the same case two different rulings.
        ruling: alone
          ? `For the ${alone}`
          : rulingShort(decided, requesterName),
        // In the court's words only while it is the jurors' own ruling: an
        // outcome the list decided (one side funded alone) is not.
        rulingChoice:
          !alone && decided === past.rounds?.[0]?.ruling
            ? rulingChoiceOf(decided)
            : undefined,
        metaEvidenceURI: past.metaEvidence?.uri,
        href: court?.href,
        host: court?.host,
      }
    })
  // The record holds the latest request's own case (its ruling stands, or
  // it was resolved): the action card then states neither the ruling nor
  // the case, which the record right under the hero already does.
  const latestCaseInRecord =
    !!request?.disputed &&
    (!!request.resolved || caseWords?.awaitingCourt === false)
  // While a case is live, what it is over: the requester's base deposit,
  // which a challenger the jurors agree with takes (DESIGN.md's bounty). The
  // action card that leads with it in the window is not drawn in court.
  const caseBounty =
    request &&
    facts?.hasDispute &&
    (facts.inCourt || facts.appealable) &&
    !request.resolved &&
    request.deposit !== undefined &&
    !ethers.BigNumber.from(request.deposit).isZero()
      ? {
          figure: groupThousands(formatEther(request.deposit)),
          symbol: nativeCurrency,
          // Only Kleros has jurors to name; the request's own arbitrator
          // decides it, as the action card says.
          title: `${formatAmount(request.deposit, nativeCurrency)}: what the challenger takes if ${
            isKlerosArbitrator(chainId, request.arbitrator)
              ? 'jurors agree'
              : 'the arbitrator agrees'
          } with them, on top of their own deposit back`,
        }
      : undefined
  const titleText =
    primaryField && hasValue(primaryField)
      ? String(primaryField.value)
      : entryName
  // An open request is decided by the arbitrator it was made with, a new
  // one by the list's; only Kleros has jurors to name.
  const klerosDecides = isKlerosArbitrator(
    chainId,
    request && !request.resolved
      ? request.arbitrator
      : tcrViewContext?.arbitrator,
  )

  return (
    <Page>
      <EntryCrumbs
        listHref={registryHref}
        listTitle={tcrTitle}
        chainId={chainId}
        entryName={entryName}
      />

      <Hero label={`${entryName} overview`}>
        <HeroLeft>
          <HeroMain>
            {loading ? (
              <SkeletonBlock $height="38px" $width="min(420px, 100%)" />
            ) : (
              <Title $size={titleSize(titleText)}>
                {primaryField ? (
                  <FieldValue field={primaryField} detailed />
                ) : (
                  entryName
                )}
              </Title>
            )}
            <StatusRow>
              {view ? (
                // The clock beside it already gives this window.
                <EntryStatus status={view} now={now} clock={false} />
              ) : (
                <SkeletonBlock $height="18px" $width="min(320px, 100%)" />
              )}
              {view && request && facts && (
                <HeroFacts
                  when={{
                    label: facts.isRegistration
                      ? 'Submitted'
                      : 'Removal requested',
                    at: facts.submissionTime,
                  }}
                  status={view.label}
                  bounty={caseBounty}
                  by={request.requester}
                  challengedBy={
                    facts.hasDispute ? request.challenger : undefined
                  }
                  now={now}
                />
              )}
            </StatusRow>
            {partyNotice && (
              <PartyNoticeRow>
                {/* No live region: its clock would be read out each minute. */}
                <Notice tone={partyNotice.tone}>{partyNotice.text}</Notice>
              </PartyNoticeRow>
            )}
          </HeroMain>
          <HeroFields>
            <ItemSubmissionPanel
              fields={fields}
              item={decodedItem}
              errors={decodedItem?.errors}
              loading={loading}
              linkedRegistry={itemMetaEvidence}
              registryAddress={itemAddress}
              kind="standard"
              leadsWithPicture={pictureSide === 'details'}
            />
            {item && chainId && (
              <EntryChecksSection
                fields={fields}
                chainId={chainId}
                registry={tcrAddress}
                itemID={item.itemID}
                requester={request?.requester}
                requesterName={facts?.requesterName}
              />
            )}
          </HeroFields>
        </HeroLeft>
        <HeroAside>
          <HeroSide>
            {item && request && facts && statusCode !== undefined ? (
              // Once one side is fully funded, the clock is the other's.
              <AppealWindowPanel
                item={item}
                request={request}
                statusCode={statusCode}
                facts={facts}
                now={now}
              />
            ) : (
              <ClockSkeleton />
            )}
          </HeroSide>
          <HeroPolicy>
            <HeroPolicyButton fileURI={metaEvidence?.fileURI}>
              <PolicyUpdatedBadge
                registryAddress={tcrAddress}
                kind="standard"
              />
            </HeroPolicyButton>
          </HeroPolicy>
          <HeroAction ref={setActionSlot} />
          {facts?.inCourt && request && (
            <ChallengeReason reason={challengeReason(request)} />
          )}
          {picture && pictureSide === 'aside' && (
            <HeroPicture>
              <ImagePlate image={picture} layout="rail" />
            </HeroPicture>
          )}
        </HeroAside>
      </Hero>

      {/* One region for a live case: where it stands, its periods, its jury
          and its actions (the design review's point 6.2). Only while the
          court is still deciding or an appeal is being funded — once the
          ruling stands, the record box below says so instead. */}
      {request &&
        facts?.hasDispute &&
        (facts.inCourt || facts.appealable) &&
        (caseWords?.awaitingCourt ?? true) && (
          <CaseRegion style={{ ['--i' as string]: 2 }}>
            <DisputeCasePanel
              chainId={chainId}
              arbitrator={request.arbitrator}
              arbitrable={tcrAddress}
              disputeID={facts.disputeID}
              disputeHref={facts.disputeHref}
              disputeHost={facts.disputeHost}
              requesterName={facts.requesterName}
              heading={caseWords?.heading ?? 'In court'}
              awaitingCourt={caseWords?.awaitingCourt ?? true}
              summary={caseWords?.summary}
              ruling={caseWords?.ruling}
              rulingChoice={caseWords?.rulingChoice}
              rulingLabel={caseWords?.rulingLabel}
              metaEvidenceURI={request.metaEvidence?.uri}
              canAddEvidence={canAddEvidence}
              holdsPageActions={!!facts.inCourt}
              funding={
                facts.appealable && decodedItem ? (
                  <StandardAppealFunding
                    item={decodedItem}
                    facts={facts}
                    appealCost={appealCost}
                    now={now}
                    chainTime={timestamp ? timestamp.toNumber() : now}
                    onFund={fundSide}
                  />
                ) : undefined
              }
              now={now}
            />
          </CaseRegion>
        )}

      <Columns>
        <Main>
          {/* The record of what the court decided, collapsed: no clock, no
              period spine. It keeps the entry's actions, since the status
              card is not rendered while the entry waits on the court. */}
          {decidedDisputes.length > 0 && (
            <DisputeRecordPanel
              chainId={chainId}
              arbitrable={tcrAddress}
              disputes={decidedDisputes}
              canAddEvidence={canAddEvidence}
              holdsPageActions={
                !!facts?.inCourt && caseWords?.awaitingCourt === false
              }
            />
          )}
          {/* Seer markets: what the entry's own fields cannot say, read
              from the market's own contract. A bordered box of its own, so
              it stands in this column rather than inside the hero. */}
          {tcrAddress !== undefined &&
            chainId !== null &&
            isSeerRegistry(tcrAddress, chainId) &&
            typeof decodedData?.[0] === 'string' &&
            typeof decodedData?.[1] === 'string' && (
              <SeerExtraDetails
                chainId={chainId}
                contractAddress={decodedData[0]}
                imagesIpfsHash={decodedData[1]}
              />
            )}
          {/* Spread the `requests` parameter to convert elements from array to an object */}
          <RequestTimelines
            item={item}
            requests={
              item?.requests &&
              item.requests.map((r: TimelineRequest) => ({ ...r }))
            }
            metaEvidence={metaEvidence}
            // The case panel carries the case link while one is live.
            caseInHero={
              !!facts?.hasDispute &&
              (facts.inCourt || facts.appealable) &&
              !!facts.disputeID
            }
          />
          {/* The contracts take evidence only while the latest request is
              open; otherwise the section stays, saying when it opens. */}
          {item && !canAddEvidence && (
            <EvidenceClosed
              reason={
                item.status === CONTRACT_STATUS.REGISTERED
                  ? `Opens if someone asks to remove this ${itemName || 'entry'}.`
                  : `Opens if this ${itemName || 'entry'} is submitted again.`
              }
            />
          )}
          <Explainer
            // The old name: readers keep the open state saved under it.
            id="item-light-how-entries-are-judged"
            eyebrow="How this entry is judged"
            heading="A deposit you get back, a bounty for spotting mistakes."
            steps={[
              {
                title: 'Follow the policy, get your deposit back',
                body: `Submitting or removing a ${itemName || 'entry'} takes a deposit. A request that follows the listing policy gets it back in full.`,
              },
              {
                title: 'Spot a mistake, earn a bounty',
                // Jurors only where the arbitrator is Kleros, as the list
                // page's explainer says.
                body: `Challenge a request that breaks the policy during its challenge period. If ${
                  klerosDecides ? 'jurors agree' : 'the arbitrator agrees'
                }, you earn the requester's base deposit and yours comes back.`,
              },
              {
                title: klerosDecides
                  ? 'Kleros jurors decide'
                  : 'The arbitrator decides',
                body: "The side they agree with gets its deposit back plus the other side's, less the arbitration cost.",
              },
            ]}
            footer={<Link to="/guide">Read the guide</Link>}
          />
        </Main>
      </Columns>
      {/* The action card draws itself in the hero, under the clock (a
          portal into HeroAction); mounted here it keeps the phone bar and
          the dialogs the URL can open out of the hero's layout. While
          jurors decide it draws no card at all. */}
      <ItemStatusCard
        item={decodedItem}
        timestamp={timestamp}
        request={item?.requests && { ...item.requests[0] }}
        modalOpen={modalOpen}
        setModalOpen={setDialogOpen}
        fundingSide={fundingSide}
        appealCost={appealCost}
        appealCostFailed={appealCostFailed}
        retryAppealCost={() => void appealCostQuery.refetch()}
        caseInRecord={latestCaseInRecord}
        heroSlot={actionSlot}
      />
    </Page>
  )
}

export default ItemDetails
