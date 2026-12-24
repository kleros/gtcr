import React, { useMemo, useRef, useState } from 'react'
import styled from 'styled-components'
import {
  parseUnits,
  decodeEventLog,
  type Address,
  type Hash,
  type TransactionReceipt,
} from 'viem'
import { useAccount, usePublicClient, useWalletClient } from 'wagmi'
import { simulateContract } from '@wagmi/core'
import { Roles, useAtlasProvider } from '@kleros/kleros-app'
import _GTCRFactory from 'assets/abis/PermanentGTCRFactory.json'
import { track, type TransactionPurpose } from 'utils/analytics'
import { JSON_UPLOAD_ROLE } from 'utils/atlas-roles'
import { getArticleFor, readExtraData } from 'utils/string'
import {
  wrapWithToast,
  errorToast,
  waitForOutcome,
} from 'utils/wrap-with-toast'
import { parseWagmiError } from 'utils/parse-wagmi-error'
import { uploadOnce } from 'utils/upload-once'
import { parseIpfs } from 'utils/ipfs-parse'
import { formatDurationLong } from 'utils/time'
import { wagmiConfig } from 'config/wagmi'
import { NETWORKS_INFO, getExplorerUrl } from 'config/networks'
import {
  defaultEvidenceDisplayUriPermanent,
  defaultTcrAddresses,
  pgtcrFactoryAddresses,
} from 'config/tcr-addresses'
import useStandardTcrView from 'hooks/standard-tcr-view'
import useNativeCurrency from 'hooks/native-currency'
import useTokenSymbol from 'hooks/token-symbol'
import { CurateIcon } from 'components/curate/icons'
import {
  Button,
  ButtonLink,
  Data,
  Label,
  Row,
  Small,
  Stack,
  StatusDot,
  truncateMiddle,
} from 'components/curate/primitives'
import {
  TxData,
  TxLink,
  TxList,
  TxPill,
  TxStep,
  type TxStatus,
} from 'components/curate/factory-shared-layout'
import { withNormalizedFileTypes } from 'pages/factory/file-types'
import {
  SafeImage,
  StepBody,
  StepHeader,
  useWalletGate,
} from 'components/curate/factory-shared-fields'
import { useCourtSummary } from 'components/curate/factory-shared-kleros'
import useArbitratorCheck from 'hooks/use-arbitrator-check'
import {
  effectivePercent,
  formatHours,
  formatMaybe,
  formatToken,
  groupAmount,
  hoursToSeconds,
  parseAmount,
  plainDecimal,
  shareOf,
  stakeProblem,
  stakeProblemText,
  typedNumber,
} from './format'
import { deployBlocker, deployProblems } from './schemas'
import type { StepProps, TcrState } from '.'

/*
 * The deploy step of the Stake factory: a review of every parameter the
 * factory will receive (each row jumps back to its step), then the
 * deployment as a transaction stepper: the IPFS upload of the list's
 * meta-evidence, the one signature (gas only), the confirmations with the
 * hash, the live list, and the optional submission to the list of lists.
 * Blockers name what stops the deploy. The meta-evidence and the factory
 * call are unchanged.
 */

/** What the deployment's transaction is, for analytics. */
const DEPLOYMENT: TransactionPurpose = { action: 'deploy', kind: 'stake' }

const getTcrMetaEvidence = async (
  tcrState: TcrState,
  evidenceDisplayInterfaceURI: string,
  uploadFile: (file: File, role: Roles) => Promise<string | null>,
) => {
  const {
    tcrTitle,
    tcrDescription,
    columns,
    itemName,
    itemNamePlural,
    tcrPrimaryDocument,
    tcrLogo,
  } = tcrState
  const metadata = {
    tcrTitle,
    tcrDescription,
    // File types as the field stores them once left ("PDF, jpg" is "pdf
    // jpg jpeg"), even if the step was left without that.
    columns: withNormalizedFileTypes(columns),
    itemName: itemName.toLowerCase(),
    itemNamePlural: itemNamePlural.toLowerCase(),
    logoURI: tcrLogo,
    requireRemovalEvidence: true,
  }

  const commonMetaEvidenceProps = {
    category: 'Curated Lists',
    question: `Does the ${
      (itemName && itemName.toLowerCase()) || 'item'
    } comply with the required criteria?`,
    fileURI: tcrPrimaryDocument,
    evidenceDisplayInterfaceURI,
    metadata,
  }

  const metaEvidenceData = {
    title: `Keep ${
      itemName
        ? `${getArticleFor(itemName)} ${itemName.toLowerCase()}`
        : 'an item'
    } in ${tcrTitle}`,
    description: `Someone requested to remove ${
      itemName
        ? `${getArticleFor(itemName)} ${itemName.toLowerCase()}`
        : 'an item'
    } from ${tcrTitle}`,
    rulingOptions: {
      titles: ['Yes, Keep It Included', 'No, Remove It'],
      descriptions: [
        `Select this if you think the ${
          (itemName && itemName.toLowerCase()) || 'item'
        } complies with the required criteria and should be kept included.`,
        `Select this if you think the ${
          (itemName && itemName.toLowerCase()) || 'item'
        } does not comply with the required criteria and should be removed.`,
      ],
    },
    ...commonMetaEvidenceProps,
  }

  const metaEvidenceFile = new File(
    [JSON.stringify(metaEvidenceData)],
    'meta-evidence.json',
    { type: 'application/json' },
  )
  const ipfsMetaEvidencePath = await uploadFile(
    metaEvidenceFile,
    JSON_UPLOAD_ROLE,
  )
  if (!ipfsMetaEvidencePath)
    throw new Error('Failed to upload meta-evidence to IPFS.')

  return {
    ipfsMetaEvidencePath,
  }
}

const pickAddress = (args: unknown): string | undefined =>
  args && typeof args === 'object' && '_address' in args
    ? ((args as { _address?: string })._address ?? undefined)
    : undefined

type Phase = 'idle' | 'uploading' | 'wallet' | 'mining' | 'done'

/* ---------- Layout ---------- */

const Review = styled.dl`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 24px;
  margin: 0;

  @media (max-width: 720px) {
    grid-template-columns: minmax(0, 1fr);
  }
`

const ReviewRow = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  /* A row beside a taller one keeps its label and value together. */
  align-content: start;
  align-items: center;
  gap: 4px 12px;
  min-height: 60px;
  padding: 10px 0;
  border-bottom: 1px solid var(--glass-border);

  dt {
    grid-column: 1;
  }

  dd {
    grid-column: 1;
    margin: 0;
    min-width: 0;
    overflow: hidden;
    color: var(--color-text);
    font-size: var(--fs-body);
    line-height: var(--lh-body);
    font-weight: 500;
    font-variant-numeric: tabular-nums;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  dd[data-mono='true'] {
    font-family: var(--font-mono);
    font-size: var(--fs-data);
  }

  dd[data-empty='true'] {
    color: var(--color-faint);
    font-weight: 400;
  }

  dd[data-warning='true'] {
    grid-column: 1 / -1;
    overflow: visible;
    white-space: normal;
    font-weight: 400;
  }

  /* An address shown in full, on two lines where it must. */
  dd[data-wrap='true'] {
    overflow: visible;
    white-space: normal;
  }

  button {
    grid-column: 2;
    grid-row: 1 / span 2;
  }
`

/** An address in the review: Geist Mono, whole, breaking anywhere on a phone. */
const AddressText = styled.span`
  font-family: var(--font-mono);
  font-size: var(--fs-data);
  font-weight: 400;
  overflow-wrap: anywhere;
`

/** The logo row's value: a 24px thumbnail beside the word. */
const LogoValue = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  vertical-align: middle;
`

const LogoThumb = styled.span`
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  overflow: hidden;
  border: 1px solid var(--glass-border);
  border-radius: var(--radius-sm);
  background: var(--color-raised);
  color: var(--color-muted);

  img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
  }
`

const EditButton = styled.button`
  padding: 4px 8px;
  border: 0;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-primary);
  font-size: var(--fs-small);
  font-weight: 500;
  cursor: pointer;
  transition: background var(--motion);

  &:hover {
    background: var(--color-primary-soft);
  }
`

const ActionArea = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-top: 4px;
`

/* ---------- The step ---------- */

type DeployProps = StepProps & {
  /** Jump back to a visual step by its title; `advanced` opens the advanced options. */
  onEditStep?: (stepTitle: string, options?: { advanced?: boolean }) => void
}

type ReviewItem = {
  label: string
  value: React.ReactNode
  title?: string
  empty?: boolean
  mono?: boolean
  /** A value that wraps instead of being cut: a whole address. */
  wrap?: boolean
  step: string
  advanced?: boolean
  /** A line under the value that must not be missed. */
  warning?: React.ReactNode
}

const Deploy = ({
  setTxState,
  tcrState,
  setTcrState,
  onEditStep,
}: DeployProps) => {
  const targetChainId = tcrState.chainId
  const { address: account } = useAccount()
  const { uploadFile } = useAtlasProvider()
  // The list's file as an earlier attempt uploaded it: deploying again
  // uploads it only if it changed (uploadOnce).
  const uploaded = useRef(new Map<string, string>())
  const publicClient = usePublicClient()
  // The list's own chain, to check a deployment again after a reload, when
  // the wallet may not be back yet or may sit on another chain.
  const receiptClient = usePublicClient({ chainId: targetChainId })
  const { data: walletClient } = useWalletClient()
  const nativeCurrency = useNativeCurrency()
  const {
    symbol: tokenSymbol,
    decimals: tokenDecimals,
    decimalsRead,
    loading: loadingToken,
  } = useTokenSymbol(tcrState.tokenAddress || undefined)
  const tokenFound =
    !!tcrState.tokenAddress &&
    !loadingToken &&
    tokenSymbol !== 'tokens' &&
    decimalsRead
  // What the stake figures are in: the token's decimals once it is read.
  const decimals = tokenFound ? tokenDecimals : 18
  const gate = useWalletGate({ verb: 'deploy', needsChain: true })
  // A deployment sent before this page reloaded, kept with the draft until
  // it is mined or fails: it reopens on its confirmations, to be checked
  // again, instead of offering to deploy a second list.
  const restored = tcrState.pendingDeploy
  const [phase, setPhase] = useState<Phase>(restored ? 'mining' : 'idle')
  const [failure, setFailure] = useState('')
  const [failedAt, setFailedAt] = useState<Phase>()
  const [txSubmitted, setTxSubmitted] = useState<string>()
  const [pendingHash, setPendingHash] = useState<Hash | undefined>(
    restored?.hash as Hash | undefined,
  )
  // Sent, but no receipt came back (viem stops waiting after three minutes,
  // or the node failed): it may still be mined, so it is not a failure, and
  // deploying again could make a second list.
  const [stillPending, setStillPending] = useState(!!restored)
  // A wait for the receipt ended without one. Only then is deploying again
  // offered, beside "Check again": a deployment restored after a reload is
  // checked first.
  const [waited, setWaited] = useState(false)
  const [metaEvidencePath, setMetaEvidencePath] = useState<string>()
  const factoryAddress =
    targetChainId === undefined
      ? undefined
      : pgtcrFactoryAddresses[targetChainId]
  const defaultTCRAddress =
    targetChainId === undefined ? undefined : defaultTcrAddresses[targetChainId]
  const evidenceDisplayInterfaceURI =
    targetChainId === undefined
      ? undefined
      : defaultEvidenceDisplayUriPermanent[targetChainId]
  const { metaEvidence, submissionDeposit } = useStandardTcrView(
    defaultTCRAddress ?? '',
  )
  const chainName =
    targetChainId === undefined
      ? 'this chain'
      : (NETWORKS_INFO[targetChainId as keyof typeof NETWORKS_INFO]?.name ??
        `chain ${targetChainId}`)
  const court = useCourtSummary(
    targetChainId,
    tcrState.arbitratorAddress,
    tcrState.arbitratorExtraData,
  )
  const problems = useMemo(() => deployProblems(tcrState), [tcrState])

  const deployedAddress =
    (txSubmitted && tcrState.transactions[txSubmitted]?.contractAddress) || ''
  const busy = phase === 'uploading' || phase === 'wallet' || phase === 'mining'

  const configError = factoryAddress
    ? evidenceDisplayInterfaceURI
      ? ''
      : `No evidence display is configured for ${chainName}, so lists cannot be deployed there yet.`
    : `No Stake Curate factory is configured for ${chainName}, so lists cannot be deployed there.`

  // The stake is encoded with the token's decimals, so they must be read first.
  const tokenBlocker = !tcrState.tokenAddress
    ? ''
    : loadingToken
      ? 'Reading the stake token'
      : tokenSymbol === 'tokens'
        ? 'No ERC-20 token could be read at the stake token address'
        : !decimalsRead
          ? `Could not read how many decimals ${tokenSymbol} has`
          : (stakeProblemText(
              stakeProblem(tcrState.submissionMinDeposit, tokenDecimals),
              tokenSymbol,
              tokenDecimals,
            ) ?? '')

  // A Stake list can never change its arbitrator: one that can't price a
  // dispute would leave the list unable to take a single entry.
  const arbitratorCheck = useArbitratorCheck(
    targetChainId,
    tcrState.arbitratorAddress,
    tcrState.arbitratorExtraData,
    chainName,
  )
  const arbitratorBlocker = arbitratorCheck.checking
    ? 'Checking the arbitrator'
    : (arbitratorCheck.problem ?? '')

  let blocker = ''
  if (configError) blocker = configError
  else if (phase === 'done') blocker = 'This list is deployed'
  else if (problems.length > 0) blocker = deployBlocker(problems)
  else if (tokenBlocker) blocker = tokenBlocker
  else if (arbitratorBlocker) blocker = arbitratorBlocker
  else if (gate.blocker) blocker = gate.blocker
  // Only the wallet stands in the way: its fix becomes the primary action.
  const walletFix =
    !busy &&
    !configError &&
    problems.length === 0 &&
    !tokenBlocker &&
    !arbitratorBlocker &&
    gate.blocker
      ? gate.fix
      : undefined

  /** Keeps a sent deployment with the draft (saved at once), or forgets it. */
  const keepPending = (pendingDeploy?: TcrState['pendingDeploy']) =>
    setTcrState((previous) => ({ ...previous, pendingDeploy }))

  const onDeploy = async () => {
    if (
      !factoryAddress ||
      !evidenceDisplayInterfaceURI ||
      !publicClient ||
      !walletClient ||
      !tokenFound
    ) {
      // Nothing was attempted: no stage failed, the reason is the status line.
      setFailedAt(undefined)
      setFailure(
        configError ||
          tokenBlocker ||
          'Your wallet is not ready. Reconnect and try again.',
      )
      return
    }
    const factory = factoryAddress as Address
    // Which stage a failure belongs to, for the stepper.
    let stage: Phase = 'uploading'
    // A deployment kept from before stays kept (in the draft too) until a
    // new one is sent: a retry cancelled or failed before the wallet sends
    // it must not forget the first, which may still go through.
    const previousHash = pendingHash
    const restorePrevious = () => {
      if (!previousHash) return false
      setPendingHash(previousHash)
      setStillPending(true)
      setWaited(true)
      setFailedAt(undefined)
      setPhase('mining')
      return true
    }
    setFailure('')
    setFailedAt(undefined)
    setPendingHash(undefined)
    setStillPending(false)
    setWaited(false)
    setMetaEvidencePath(undefined)
    try {
      setPhase('uploading')
      const { ipfsMetaEvidencePath } = await getTcrMetaEvidence(
        tcrState,
        evidenceDisplayInterfaceURI,
        (file, role) => uploadOnce(uploadFile, uploaded.current, file, role),
      )
      setMetaEvidencePath(ipfsMetaEvidencePath)

      track('upload_done', DEPLOYMENT)
      stage = 'wallet'
      setPhase('wallet')
      const { request } = await simulateContract(wagmiConfig, {
        address: factory,
        abi: _GTCRFactory,
        functionName: 'deploy',
        args: [
          tcrState.arbitratorAddress,
          tcrState.arbitratorExtraData,
          ipfsMetaEvidencePath,
          tcrState.governorAddress,
          tcrState.tokenAddress,
          // The typed minimum is in tokens: encode it in the token's base units
          // (plainDecimal writes out an exponent such as "5e-14" first).
          parseUnits(
            plainDecimal(tcrState.submissionMinDeposit),
            tokenDecimals,
          ),
          // Hours to seconds, read as typed ("84,5" is 84.5).
          [
            Math.round(typedNumber(tcrState.submissionPeriodDuration) * 3600),
            Math.round(typedNumber(tcrState.reinclusionPeriodDuration) * 3600),
            Math.round(typedNumber(tcrState.withdrawingPeriodDuration) * 3600),
            Math.round(typedNumber(tcrState.arbitrationParamsCooldown) * 3600),
          ],
          // Percent to basis points, exactly as typed (12.5% is 1250).
          [
            Math.round(typedNumber(tcrState.sharedStakeMultiplier) * 100),
            Math.round(typedNumber(tcrState.winnerStakeMultiplier) * 100),
            Math.round(typedNumber(tcrState.loserStakeMultiplier) * 100),
            Math.round(typedNumber(tcrState.challengeStakeMultiplier) * 100),
          ],
        ],
        gas: 8000000n,
        account,
      })

      const result = await wrapWithToast(
        async () => {
          const hash = await walletClient.writeContract(request)
          // Signed: show the hash while the confirmations come in, and keep
          // it with the draft for a reload in the meantime.
          stage = 'mining'
          setPendingHash(hash)
          setPhase('mining')
          keepPending({ hash })
          return hash
        },
        publicClient,
        DEPLOYMENT,
        {
          // The page has its own pending step (Check again, Deploy again).
          waitForLate: false,
          // Sped up in the wallet: the page and the draft follow the new hash,
          // which a reload or Check again must wait for.
          onHash: (next) => {
            setPendingHash(next)
            keepPending({ hash: next })
          },
        },
      )

      if (result.status && result.result) onMined(result.result)
      // Sent (the callback above moved the stage on), but no receipt, which
      // a revert would have: the transaction is still pending. Unless the
      // wallet cancelled or replaced it: then it never will be.
      else if (
        (stage as Phase) === 'mining' &&
        !result.result &&
        !result.replaced
      ) {
        setStillPending(true)
        setWaited(true)
      } else {
        // Reverted on chain, or cancelled: nothing is pending any more. A
        // retry the wallet refused goes back to the deployment kept before.
        if ((stage as Phase) === 'mining') keepPending(undefined)
        else if (restorePrevious()) return
        setFailedAt(stage)
        setPhase('idle')
        setFailure('The transaction did not go through.')
      }
    } catch (err) {
      console.error('Error deploying list:', err)
      const message = parseWagmiError(err)
      errorToast(message)
      if ((stage as Phase) !== 'mining' && restorePrevious()) return
      setFailedAt(stage)
      setPhase('idle')
      setFailure(message)
    }
  }

  /** The deployment is mined: the list's address, saved with the transaction. */
  const onMined = (receipt: TransactionReceipt) => {
    const txHash = receipt.transactionHash
    setTxSubmitted(txHash)

    let contractAddress: string | undefined
    try {
      const newGTCRLog = receipt.logs
        .map((log) => {
          try {
            return decodeEventLog({
              abi: _GTCRFactory,
              data: log.data,
              topics: log.topics,
            })
          } catch {
            return null
          }
        })
        .find((parsed) => parsed && parsed.eventName === 'NewGTCR')

      if (newGTCRLog) contractAddress = pickAddress(newGTCRLog.args)
    } catch (err) {
      console.error('Error parsing deploy logs:', err)
    }

    setTxState({
      txHash,
      networkId: targetChainId,
      status: 'mined',
      contractAddress,
    })
    setTcrState((prevState) => ({
      ...prevState,
      finished: true,
      pendingDeploy: undefined,
    }))
    setPhase('done')
  }

  /** Waits for the same transaction again; nothing new is sent. */
  const checkAgain = async () => {
    if (!receiptClient || !pendingHash) return
    setStillPending(false)
    try {
      const { receipt, replacement } = await waitForOutcome(
        receiptClient,
        pendingHash,
      )
      // viem answers a replaced transaction with its replacement's receipt,
      // which succeeded: a cancel from the wallet, or another transaction in
      // its place, deployed nothing. Only a speed-up did.
      const replaced = !!replacement && replacement.reason !== 'repriced'
      if (receipt.status === 'success' && !replaced) onMined(receipt)
      else {
        keepPending(undefined)
        setFailedAt('mining')
        setPhase('idle')
        setFailure('The transaction did not go through.')
      }
    } catch (err) {
      console.error('Error waiting for the deploy transaction:', err)
      setStillPending(true)
      setWaited(true)
    }
  }

  /* ---------- Stepper state ---------- */

  const order: Phase[] = ['uploading', 'wallet', 'mining', 'done']
  const reached = order.indexOf(phase)
  const stepStatus = (stage: Phase): TxStatus => {
    if (phase === 'idle') {
      // After a failure, show how far the last attempt got.
      if (!failedAt) return 'upcoming'
      const failed = order.indexOf(failedAt)
      const at = order.indexOf(stage)
      return at < failed ? 'done' : at === failed ? 'failed' : 'upcoming'
    }
    const at = order.indexOf(stage)
    if (phase === 'done' || at < reached) return 'done'
    return at === reached ? 'active' : 'upcoming'
  }

  const explorer =
    targetChainId === undefined ? undefined : getExplorerUrl(targetChainId)
  const shownHash = txSubmitted ?? pendingHash
  const listOfListsTitle = metaEvidence?.metadata?.tcrTitle || 'Curated Lists'
  const listOfListsDeposit = formatMaybe(submissionDeposit)

  /* ---------- Review ---------- */

  const extra = readExtraData(tcrState.arbitratorExtraData)
  const fields = tcrState.columns
    .map((column) => column.label)
    .filter(Boolean)
    .join(', ')
  const percent = effectivePercent(tcrState.challengeStakeMultiplier)
  // A multiplier as the deploy call sends it.
  const percentText = (value: unknown) => `${effectivePercent(value) ?? value}%`
  // Base units as the deploy call encodes them (the token's own decimals).
  const stake = parseAmount(tcrState.submissionMinDeposit, decimals)
  const stakeText = groupAmount(formatToken(stake, decimals))
  const challengerText =
    stake && percent !== null
      ? groupAmount(formatToken(shareOf(stake, percent), decimals))
      : null
  const logo = tcrState.tcrLogo ? parseIpfs(tcrState.tcrLogo) : ''
  const governorIsWallet =
    !!account &&
    !!tcrState.governorAddress &&
    tcrState.governorAddress.toLowerCase() === account.toLowerCase()
  // Days and hours, as the Standard review and the preview read them; the
  // hours typed in the wizard on hover.
  const hours = (value: number | string) => {
    const seconds = hoursToSeconds(value)
    return {
      value:
        seconds === null || seconds === 0
          ? formatHours(value)
          : formatDurationLong(seconds),
      title: formatHours(value),
    }
  }

  const reviewRows: ReviewItem[] = [
    {
      label: 'Name',
      value: tcrState.tcrTitle || 'Not set',
      empty: !tcrState.tcrTitle,
      step: 'Name',
    },
    {
      label: 'Description',
      value: tcrState.tcrDescription || 'Not set',
      empty: !tcrState.tcrDescription,
      step: 'Description',
    },
    {
      label: 'Logo',
      value: (
        <LogoValue>
          <LogoThumb>
            <SafeImage
              src={logo || undefined}
              alt=""
              fallback={<CurateIcon name="registry" size={12} />}
            />
          </LogoThumb>
          {tcrState.tcrLogo ? 'Uploaded' : 'Not uploaded'}
        </LogoValue>
      ),
      title: tcrState.tcrLogo ? 'Uploaded' : 'Not uploaded',
      empty: !tcrState.tcrLogo,
      step: 'Logo',
    },
    {
      label: 'Policy',
      value: tcrState.tcrPrimaryDocument ? 'Uploaded' : 'Not uploaded',
      empty: !tcrState.tcrPrimaryDocument,
      step: 'Policy',
    },
    {
      label: 'Entries',
      value: `${tcrState.itemName || '—'} / ${tcrState.itemNamePlural || '—'}`,
      step: 'Item name',
    },
    {
      label: 'Fields',
      value: fields || 'None named',
      empty: !fields,
      step: 'Fields',
    },
    // Addresses in full: the creator checks what they deploy.
    {
      label: 'Stake token',
      value: tcrState.tokenAddress ? (
        <>
          {tokenSymbol} · <AddressText>{tcrState.tokenAddress}</AddressText>
        </>
      ) : (
        'Not set'
      ),
      title: tcrState.tokenAddress,
      empty: !tcrState.tokenAddress,
      wrap: true,
      step: 'Token',
    },
    {
      label: 'Minimum stake',
      value:
        stakeText === null
          ? 'Not a valid amount'
          : `${stakeText} ${tokenSymbol}`,
      empty: stakeText === null,
      step: 'Stake',
    },
    {
      label: 'Challenger stake',
      value:
        percent === null
          ? 'Not set'
          : `${percent}%${challengerText ? ` · ${challengerText} ${tokenSymbol} at the minimum` : ' of the entry’s stake'}`,
      empty: percent === null,
      step: 'Stake',
      advanced: true,
    },
    {
      label: 'Submission period',
      ...hours(tcrState.submissionPeriodDuration),
      step: 'Stake',
      advanced: true,
    },
    {
      label: 'Reinclusion period',
      ...hours(tcrState.reinclusionPeriodDuration),
      step: 'Stake',
      advanced: true,
    },
    {
      label: 'Withdrawing period',
      ...hours(tcrState.withdrawingPeriodDuration),
      step: 'Stake',
      advanced: true,
    },
    {
      label: 'Cooldown',
      ...hours(tcrState.arbitrationParamsCooldown),
      step: 'Stake',
      advanced: true,
    },
    {
      label: 'Court',
      value: court.text
        ? court.text
        : extra
          ? `Court ${extra.courtID} · ${extra.numberOfJurors} juror${extra.numberOfJurors === 1 ? '' : 's'}`
          : truncateMiddle(tcrState.arbitratorExtraData || '', 10, 6),
      mono: !court.text && !extra,
      title: tcrState.arbitratorExtraData,
      step: 'Stake',
    },
    {
      label: 'Arbitrator',
      value: tcrState.arbitratorAddress ? (
        <AddressText>{tcrState.arbitratorAddress}</AddressText>
      ) : (
        'Not set'
      ),
      title: tcrState.arbitratorAddress,
      empty: !tcrState.arbitratorAddress,
      wrap: true,
      step: 'Stake',
      advanced: true,
    },
    // Who can change the list later. Drafts are kept per chain, not per
    // wallet, so the review says when it is not the connected wallet.
    {
      label: 'Governor',
      value: tcrState.governorAddress ? (
        <>
          <AddressText>{tcrState.governorAddress}</AddressText>
          {governorIsWallet ? ' (your wallet)' : ' (not your wallet)'}
        </>
      ) : (
        'Not set'
      ),
      title: tcrState.governorAddress,
      empty: !tcrState.governorAddress,
      wrap: true,
      step: 'Stake',
      advanced: true,
      warning:
        account && tcrState.governorAddress && !governorIsWallet
          ? 'Not the connected wallet: only this address will be able to change the list’s settings.'
          : undefined,
    },
    {
      label: 'Appeal multipliers',
      value: `shared ${percentText(tcrState.sharedStakeMultiplier)} · winner ${percentText(tcrState.winnerStakeMultiplier)} · loser ${percentText(tcrState.loserStakeMultiplier)}`,
      step: 'Stake',
      advanced: true,
    },
  ]

  return (
    <StepBody>
      <StepHeader
        heading={phase === 'done' ? 'List deployed' : 'Review and deploy'}
        lede={
          phase === 'done'
            ? 'The list is live; it is also saved in this browser under your deployments.'
            : `One transaction on ${chainName}, gas only: submitters stake ${tokenSymbol} and pay arbitration in ${nativeCurrency} later. The governor can change most parameters; the stake token, the arbitrator and the cooldown are fixed.`
        }
      />

      {phase === 'idle' && (
        <Review aria-label="Review">
          {reviewRows.map((row) => (
            <ReviewRow key={row.label}>
              <Label as="dt" $tone="faint">
                {row.label}
              </Label>
              <dd
                data-empty={row.empty || undefined}
                data-mono={row.mono || undefined}
                data-wrap={row.wrap || undefined}
                title={
                  row.title ??
                  (typeof row.value === 'string' ? row.value : undefined)
                }
              >
                {row.value}
              </dd>
              {row.warning && <dd data-warning="true">{row.warning}</dd>}
              {onEditStep && (
                <EditButton
                  type="button"
                  aria-label={`Edit ${row.label.toLowerCase()}`}
                  onClick={() =>
                    onEditStep(row.step, { advanced: row.advanced })
                  }
                >
                  Edit
                </EditButton>
              )}
            </ReviewRow>
          ))}
        </Review>
      )}

      <Stack $gap={14}>
        <Label $tone="faint">
          {phase === 'idle' && !failedAt ? 'What deploying does' : 'Deployment'}
        </Label>
        <TxList aria-label="Deployment steps">
          <TxStep
            index={0}
            number={1}
            status={stepStatus('uploading')}
            title="Upload the list details"
            tag="IPFS"
            note={
              stepStatus('uploading') === 'failed'
                ? 'The upload failed, so nothing was deployed.'
                : 'One small file: the rules, the fields and the policy link.'
            }
          >
            {metaEvidencePath && (
              <TxData>
                <TxLink
                  href={parseIpfs(metaEvidencePath)}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={metaEvidencePath}
                >
                  <span>Rules</span>
                  {truncateMiddle(
                    metaEvidencePath.replace(/^\/?ipfs\//, '').split('/')[0],
                    6,
                    4,
                  )}
                </TxLink>
              </TxData>
            )}
          </TxStep>
          <TxStep
            index={1}
            number={2}
            status={stepStatus('wallet')}
            title="Sign one transaction"
            tag="Gas only"
            note={
              stepStatus('wallet') === 'failed'
                ? 'The transaction was not sent, so nothing was deployed.'
                : 'Confirm in your wallet. The factory deploys the list; it takes no deposit.'
            }
          />
          <TxStep
            index={2}
            number={3}
            status={stepStatus('mining')}
            title="Wait for two confirmations"
            note={
              stepStatus('mining') === 'failed'
                ? 'The transaction did not go through; nothing was deployed.'
                : stillPending && !waited
                  ? 'Sent before this page reloaded: check whether it went through.'
                  : stillPending
                    ? 'Not mined yet, but it may still go through: follow it on the explorer before deploying again.'
                    : 'Keep this page open until the transaction is mined.'
            }
          >
            {shownHash && (
              <TxData>
                {explorer ? (
                  <TxLink
                    href={`${explorer}/tx/${shownHash}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={shownHash}
                  >
                    <span>Transaction</span>
                    {truncateMiddle(shownHash, 8, 6)}
                    <CurateIcon name="external" size={12} />
                  </TxLink>
                ) : (
                  <TxPill title={shownHash}>
                    <span>Transaction</span>
                    {truncateMiddle(shownHash, 8, 6)}
                  </TxPill>
                )}
              </TxData>
            )}
          </TxStep>
          <TxStep
            index={3}
            number={4}
            status={phase === 'done' ? 'done' : 'upcoming'}
            title="The list goes live"
          >
            {phase === 'done' && deployedAddress && (
              <TxData>
                {explorer ? (
                  <TxLink
                    href={`${explorer}/address/${deployedAddress}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={deployedAddress}
                  >
                    <span>Address</span>
                    {truncateMiddle(deployedAddress, 8, 6)}
                    <CurateIcon name="external" size={12} />
                  </TxLink>
                ) : (
                  <TxPill title={deployedAddress}>
                    <span>Address</span>
                    {truncateMiddle(deployedAddress, 8, 6)}
                  </TxPill>
                )}
              </TxData>
            )}
          </TxStep>
          <TxStep
            index={4}
            number={5}
            status="upcoming"
            title={`Submit it to ${listOfListsTitle}`}
            tag={
              listOfListsDeposit
                ? `Optional · ${listOfListsDeposit} ${nativeCurrency} deposit`
                : 'Optional'
            }
            last
          />
        </TxList>
      </Stack>

      {phase !== 'done' ? (
        <ActionArea>
          <Row $gap={10} $wrap>
            {stillPending ? (
              <>
                <Button type="button" $variant="primary" onClick={checkAgain}>
                  Check again
                </Button>
                {/* After a wait that found no receipt: a dropped transaction must not lock the draft. */}
                {waited && !blocker && (
                  <Button type="button" $variant="secondary" onClick={onDeploy}>
                    Deploy again
                  </Button>
                )}
              </>
            ) : walletFix ? (
              <Button
                type="button"
                $variant="primary"
                disabled={walletFix.loading}
                onClick={walletFix.onClick}
              >
                {walletFix.loading ? 'Waiting…' : walletFix.label}
              </Button>
            ) : (
              <Button
                type="button"
                $variant="primary"
                disabled={!!blocker || busy}
                aria-disabled={!!blocker || busy}
                title={blocker || undefined}
                onClick={onDeploy}
              >
                {phase === 'uploading'
                  ? 'Uploading…'
                  : phase === 'wallet'
                    ? 'Waiting for your signature…'
                    : phase === 'mining'
                      ? 'Confirming…'
                      : failedAt
                        ? 'Deploy again'
                        : 'Deploy the list'}
              </Button>
            )}
          </Row>
          <div role="status">
            {busy ? (
              <Row $gap={8}>
                <StatusDot $tone="window" aria-hidden />
                <Small $muted>
                  {phase === 'uploading'
                    ? 'Uploading the list metadata to IPFS'
                    : phase === 'wallet'
                      ? 'Waiting for your wallet: confirm the deployment'
                      : stillPending && !waited
                        ? 'Check whether the transaction went through'
                        : stillPending
                          ? 'The transaction is still pending'
                          : 'Deploying: waiting for the transaction; keep this page open'}
                </Small>
              </Row>
            ) : failedAt || failure ? (
              <Row $gap={8} $align="flex-start">
                <StatusDot $tone="off" aria-hidden style={{ marginTop: 6 }} />
                <Small $muted>
                  <Small>Deployment failed</Small>
                  {failure ? ` · ${failure}` : ''}
                </Small>
              </Row>
            ) : blocker && !walletFix ? (
              <Row $gap={8}>
                <StatusDot $tone="neutral" aria-hidden />
                <Small $muted>{blocker}</Small>
              </Row>
            ) : null}
          </div>
        </ActionArea>
      ) : (
        <ActionArea>
          <Row $gap={8} role="status" $wrap>
            <StatusDot $tone="registered" aria-hidden />
            <Small>Deployed</Small>
            {deployedAddress && (
              <Data $mono $muted $weight={400} title={deployedAddress}>
                {truncateMiddle(deployedAddress, 10, 8)}
              </Data>
            )}
          </Row>
          <Row $gap={10} $wrap>
            {targetChainId !== undefined && deployedAddress && (
              <ButtonLink
                to={`/tcr/${targetChainId}/${deployedAddress}`}
                $variant="primary"
              >
                Open {tcrState.tcrTitle}
              </ButtonLink>
            )}
            {targetChainId !== undefined && defaultTCRAddress && (
              // Its submit page, with the new list's address as the first
              // value (a list of lists' column), as the Standard deploy's form.
              <ButtonLink
                to={
                  deployedAddress
                    ? `/tcr/${targetChainId}/${defaultTCRAddress}/submit?address=${deployedAddress}`
                    : `/tcr/${targetChainId}/${defaultTCRAddress}`
                }
                $variant="secondary"
              >
                Submit it to {listOfListsTitle}
              </ButtonLink>
            )}
          </Row>
          <Small $muted>
            Bookmark the address. Submitting the list to the list of lists helps
            other people find it.
          </Small>
        </ActionArea>
      )}
    </StepBody>
  )
}

export default Deploy
