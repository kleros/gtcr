import React, { useCallback, useEffect, useId, useMemo, useState } from 'react'
import type { BigNumber } from 'ethers'
import { useAccount, usePublicClient, useWalletClient } from 'wagmi'
import { simulateContract } from '@wagmi/core'
import { erc20Abi } from 'viem'
import { useAtlasProvider } from '@kleros/kleros-app'
import _gtcr from 'assets/abis/PermanentGTCR.json'
import EvidenceForm, { type EvidenceFormValues } from 'components/evidence-form'
import ListingCriteriaLink from 'components/listing-criteria-link'
import useNativeCurrency from 'hooks/native-currency'
import useTokenSymbol from 'hooks/token-symbol'
import { track, type TransactionPurpose } from 'utils/analytics'
import { uploadEvidence } from 'utils/upload-evidence'
import { wrapWithToast, errorToast } from 'utils/wrap-with-toast'
import { parseWagmiError } from 'utils/parse-wagmi-error'
import { wagmiConfig } from 'config/wagmi'
import { Body, Button, Small, Stack } from 'components/curate/primitives'
import {
  WhatHappensNext,
  sendPhaseLabel,
  type SendPhase,
} from 'components/curate/what-happens-next'
import {
  APPROVE_ABI,
  DialogColumns,
  FormBlock,
  GateHelper,
  ModalShell,
  ModalSkeleton,
  MULTIPLIER_DIVISOR,
  PolicyText,
  StepRow,
  TX_PHASE_LABEL,
  applyMultiplier,
  nativeText,
  tokenText,
  useActionGate,
  type ActionGate,
  type TxPhase,
} from './shell'

const capitalize = (text: string) =>
  text ? text.charAt(0).toUpperCase() + text.slice(1) : text

/*
 * Challenge a Stake Curate item. The challenger stakes a share of the item's
 * stake in the list's ERC20 token (approve first) and pays the native
 * arbitration cost that opens the dispute. What each side can win or lose is
 * spelled out before anything is signed.
 */

interface ChallengeModalProps {
  item: SubgraphItem
  itemName?: string
  onCancel: () => void
  /** The cost of the arbitration setting the contract picks for this entry. */
  arbitrationCost?: BigNumber
  /** That setting's policy; the newest one when not given. */
  policyURI?: string
  visible?: boolean
  title?: React.ReactNode
  [key: string]: unknown
}

const ChallengeModal = ({
  item,
  itemName,
  onCancel,
  arbitrationCost,
  policyURI,
  visible = false,
  title,
}: ChallengeModalProps) => {
  const registry = item.registry
  const registryAddress = registry?.id
  const tokenAddress = registry?.token
  const fileURI =
    policyURI ?? registry?.arbitrationSettings?.[0]?.metadata?.policyURI
  const { address: account } = useAccount()
  const publicClient = usePublicClient()
  const { data: walletClient } = useWalletClient()
  const { uploadFile } = useAtlasProvider()
  const nativeCurrency = useNativeCurrency()
  const gate = useActionGate('challenge', { needsSignIn: true })
  // Per-instance form id: the list page mounts the same modal.
  const formId = useId()

  // Undefined until read: the dialog never states a balance it did not load.
  const [balance, setBalance] = useState<bigint>()
  const [allowance, setAllowance] = useState<bigint>()
  const [nativeBalance, setNativeBalance] = useState<bigint>()
  const [multiplierDivisor, setMultiplierDivisor] = useState<bigint>()
  const [checkingToken, setCheckingToken] = useState(false)
  const [checkFailed, setCheckFailed] = useState(false)
  const [approvePhase, setApprovePhase] = useState<TxPhase>()
  // Where the challenge being sent is: uploading, in the wallet, being mined.
  const [challengePhase, setChallengePhase] = useState<SendPhase>()
  const isChallenging = !!challengePhase
  // Whether the justification has anything in it (EvidenceForm tells).
  const [drafted, setDrafted] = useState(false)
  const { symbol: tokenSymbol, decimals: tokenDecimals } =
    useTokenSymbol(tokenAddress)

  const name = itemName || 'item'

  const challengeStake = useMemo(
    () =>
      applyMultiplier(
        item.stake || 0,
        registry?.challengeStakeMultiplier,
        multiplierDivisor ?? MULTIPLIER_DIVISOR,
      ),
    [item.stake, multiplierDivisor, registry?.challengeStakeMultiplier],
  )
  const arbitrationWei = BigInt((arbitrationCost || 0).toString())

  const checkTokenStatus = useCallback(async () => {
    if (!account || !publicClient || !tokenAddress || !registryAddress) return

    setCheckingToken(true)
    setCheckFailed(false)
    try {
      const [bal, allow, nativeBal, divisor] = await Promise.all([
        publicClient.readContract({
          address: tokenAddress,
          abi: erc20Abi,
          functionName: 'balanceOf',
          args: [account],
        }),
        publicClient.readContract({
          address: tokenAddress,
          abi: erc20Abi,
          functionName: 'allowance',
          args: [account, registryAddress],
        }),
        publicClient.getBalance({ address: account }),
        publicClient.readContract({
          address: registryAddress,
          abi: _gtcr,
          functionName: 'MULTIPLIER_DIVISOR',
        }),
      ])
      setBalance(bal)
      setAllowance(allow)
      setNativeBalance(nativeBal)
      setMultiplierDivisor(BigInt(String(divisor)))
    } catch (err) {
      console.error('Error checking token status:', err)
      setCheckFailed(true)
    }
    setCheckingToken(false)
  }, [account, publicClient, tokenAddress, registryAddress])

  // The dialog is mounted with the page: read when it opens, so tokens
  // bought since the page loaded count.
  useEffect(() => {
    if (visible) checkTokenStatus()
  }, [visible, checkTokenStatus])

  // Reset loading states when the modal unmounts.
  useEffect(
    () => () => {
      setApprovePhase(undefined)
      setChallengePhase(undefined)
    },
    [],
  )

  const handleApprove = useCallback(async () => {
    if (
      !account ||
      !walletClient ||
      !publicClient ||
      !tokenAddress ||
      !registryAddress
    )
      return
    setApprovePhase('wallet')
    try {
      const { request } = await simulateContract(wagmiConfig, {
        address: tokenAddress,
        abi: APPROVE_ABI,
        functionName: 'approve',
        args: [registryAddress, challengeStake],
        account,
      })

      const result = await wrapWithToast(
        () =>
          walletClient.writeContract(request).then((hash) => {
            // Signed: the chain has yet to confirm it.
            setApprovePhase('mining')
            return hash
          }),
        publicClient,
        { action: 'approve', kind: 'stake', registry: registryAddress },
      )

      if (result.status) {
        await checkTokenStatus()
        setTimeout(async () => {
          await checkTokenStatus()
        }, 5000)
      }
    } catch (err) {
      console.error('Error approving token:', err)
      errorToast(parseWagmiError(err))
    }
    setApprovePhase(undefined)
  }, [
    tokenAddress,
    registryAddress,
    challengeStake,
    checkTokenStatus,
    account,
    walletClient,
    publicClient,
  ])

  const challengeRequest = async ({
    title: evidenceTitle,
    description,
    evidenceAttachment,
  }: EvidenceFormValues) => {
    if (
      !account ||
      !walletClient ||
      !publicClient ||
      !registryAddress ||
      !arbitrationCost
    )
      return
    const purpose: TransactionPurpose = {
      action: 'challenge',
      kind: 'stake',
      registry: registryAddress,
    }
    setChallengePhase('uploading')
    try {
      const ipfsEvidencePath = await uploadEvidence({
        title: evidenceTitle || 'Challenge justification',
        description: description ?? '',
        attachment: evidenceAttachment,
        uploadFile,
      })

      track('upload_done', purpose)
      setChallengePhase('wallet')
      const { request } = await simulateContract(wagmiConfig, {
        address: registryAddress,
        abi: _gtcr,
        functionName: 'challengeItem',
        args: [item.itemID, ipfsEvidencePath],
        value: BigInt(arbitrationCost.toString()),
        account,
      })

      const result = await wrapWithToast(
        () =>
          walletClient.writeContract(request).then((hash) => {
            setChallengePhase('mining')
            return hash
          }),
        publicClient,
        purpose,
      )

      if (result.status) onCancel()
    } catch (err) {
      console.error('Error challenging item:', err)
      errorToast(parseWagmiError(err))
    }
    setChallengePhase(undefined)
  }

  // Closing leaves a transaction in flight locked: the dialog stays mounted,
  // so reopened it cannot send that transaction a second time. The
  // transaction's own end clears the lock.
  const close = () => onCancel()

  const confirm = () => {
    // useId ids hold colons, so the selector is escaped.
    const form = document.querySelector(`#${CSS.escape(formId)}`)
    if (form instanceof HTMLFormElement) form.requestSubmit()
  }

  const balancesRead =
    balance !== undefined &&
    allowance !== undefined &&
    nativeBalance !== undefined
  const hasEnoughBalance = balance !== undefined && balance >= challengeStake
  const hasEnoughAllowance =
    allowance !== undefined && allowance >= challengeStake
  const hasEnoughNativeBalance =
    nativeBalance !== undefined && nativeBalance >= arbitrationWei

  // While a balance is what blocks, funds bought in another tab or app
  // count as soon as the person comes back to this one.
  const shortOfFunds =
    visible &&
    gate.ready &&
    balancesRead &&
    (!hasEnoughBalance || !hasEnoughNativeBalance)
  useEffect(() => {
    if (!shortOfFunds) return
    const recheck = () => {
      checkTokenStatus()
    }
    window.addEventListener('focus', recheck)
    return () => window.removeEventListener('focus', recheck)
  }, [shortOfFunds, checkTokenStatus])

  const stakeText = tokenText(challengeStake, tokenDecimals, tokenSymbol)
  const costText = nativeText(arbitrationWei, nativeCurrency)
  const itemStakeText = tokenText(item.stake || 0, tokenDecimals, tokenSymbol)
  const itemDeposit = item.arbitrationDeposit as string | undefined
  const depositText = itemDeposit
    ? nativeText(itemDeposit, nativeCurrency)
    : 'its arbitration deposit'
  const halfDepositText = itemDeposit
    ? nativeText(BigInt(itemDeposit) / 2n, nativeCurrency)
    : 'half of its arbitration deposit'

  const blocker = !gate.ready
    ? gate.blocker
    : checkingToken
      ? 'Checking balances'
      : checkFailed
        ? `Could not read your ${tokenSymbol} balance`
        : !balancesRead
          ? 'Checking balances'
          : !hasEnoughBalance
            ? `Not enough ${tokenSymbol}: you hold ${tokenText(balance, tokenDecimals, tokenSymbol)}`
            : !hasEnoughNativeBalance
              ? `Not enough ${nativeCurrency} for the arbitration cost`
              : !hasEnoughAllowance
                ? `Approve ${tokenSymbol} first`
                : undefined
  // A failed read is said as such, never as an empty wallet, with one
  // button that reads the balances again.
  const retry: ActionGate | undefined =
    gate.ready && checkFailed && !checkingToken
      ? {
          ready: false,
          blocker,
          helper: {
            label: 'Try again',
            onClick: () => void checkTokenStatus(),
          },
        }
      : undefined
  const showApprove =
    gate.ready &&
    !checkingToken &&
    !checkFailed &&
    balancesRead &&
    hasEnoughBalance &&
    !hasEnoughAllowance

  return (
    <ModalShell
      open={visible}
      title={title ?? `Challenge ${name}`}
      eyebrow={capitalize(name)}
      onClose={close}
      discardWarning={
        drafted && !isChallenging
          ? 'Close this? Your justification will be lost.'
          : undefined
      }
      width="lg"
    >
      {arbitrationCost ? (
        <DialogColumns>
          <Stack $gap={16}>
            <Body>
              Tell the jurors why this {name} breaks the{' '}
              <ListingCriteriaLink fileURI={fileURI}>
                <PolicyText as="span">listing policy</PolicyText>
              </ListingCriteriaLink>
              . Your justification is published as evidence.
            </Body>
            <FormBlock>
              <EvidenceForm
                onSubmit={challengeRequest}
                formID={formId}
                onDraftChange={setDrafted}
              />
            </FormBlock>
          </Stack>

          <Stack $gap={12}>
            {showApprove && (
              <StepRow>
                <Small>
                  Step 1 of 2 · Allow the list to lock your {tokenSymbol} stake.
                  One transaction, then the challenge itself.
                </Small>
                <Button
                  type="button"
                  $variant="primary"
                  $size="sm"
                  $block
                  disabled={!!approvePhase}
                  onClick={handleApprove}
                >
                  {approvePhase
                    ? TX_PHASE_LABEL[approvePhase]
                    : `Approve ${stakeText}`}
                </Button>
              </StepRow>
            )}
            {gate.ready && hasEnoughAllowance && (
              <Small $muted role="status">
                {tokenSymbol} approved. Step 2 of 2 stakes it and opens the
                dispute.
              </Small>
            )}

            <WhatHappensNext
              receipt={[
                { label: 'Challenge stake', value: stakeText },
                { label: 'Arbitration cost', value: costText },
              ]}
              total={`${stakeText} + ${costText}`}
              steps={[
                {
                  title: 'You stake and pay the arbitration cost',
                  body: `${stakeText} is locked as your stake and ${costText} pays the jurors. The ${name} becomes Disputed at once.`,
                },
                {
                  title: 'Jurors decide',
                  body: 'Both sides can add evidence while the case runs. A ruling can be appealed by funding the next round.',
                },
                {
                  title: 'Jurors agree: you earn the stake',
                  body: `You receive the ${name}'s stake of ${itemStakeText}, your ${stakeText} back and ${depositText}. The ${name} leaves the list.`,
                },
                {
                  title: `Jurors keep the ${name}`,
                  branch: true,
                  body: `Your ${stakeText} is added to the ${name}'s stake and the ${costText} is not returned. The ${name} stays listed.`,
                },
                {
                  title: 'Jurors refuse to rule',
                  branch: true,
                  body: `Your ${stakeText} comes back, you receive ${halfDepositText}, and the ${name} is withdrawn from the list.`,
                },
              ]}
              confirmLabel={`Challenge ${name}`}
              onConfirm={confirm}
              confirmDisabled={Boolean(blocker)}
              confirmBlocker={blocker}
              loading={isChallenging}
              loadingLabel={sendPhaseLabel(challengePhase)}
            />
            <GateHelper gate={retry ?? gate} caption={false} />
          </Stack>
        </DialogColumns>
      ) : (
        <ModalSkeleton />
      )}
    </ModalShell>
  )
}

export default ChallengeModal
