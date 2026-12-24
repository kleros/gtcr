import React, { useState, useContext, useEffect, useMemo, useRef } from 'react'
import styled from 'styled-components'
import { BigNumber } from 'ethers'
import { useAccount, usePublicClient, useWalletClient } from 'wagmi'
import { simulateContract } from '@wagmi/core'
import { type Address } from 'viem'
import _gtcr from 'assets/abis/LightGeneralizedTCR.json'
import {
  STATUS_CODE,
  PARTY,
  SUBGRAPH_RULING,
  CONTRACT_STATUS,
} from 'utils/item-status'
import { StandardTCRViewContext } from 'contexts/standard-tcr-view-context'
import useRequiredFees from 'hooks/required-fees'
import useNativeCurrency from 'hooks/native-currency'
import useNow from 'hooks/use-now'
import { formatAbsolute, formatDuration } from 'utils/time'
import { wrapWithToast, errorToast, infoToast } from 'utils/wrap-with-toast'
import { parseWagmiError } from 'utils/parse-wagmi-error'
import { wagmiConfig } from 'config/wagmi'
import { CurateIcon } from 'components/curate/icons'
import {
  Body,
  Button,
  Data,
  Label,
  Row,
  SkeletonBlock,
  Stack,
  TextInput,
} from 'components/curate/primitives'
import {
  WhatHappensNext,
  sendPhaseLabel,
  type OutcomeStep,
  type ReceiptLine,
  type SendPhase,
} from 'components/curate/what-happens-next'
import { Dialog, DialogColumns } from 'components/curate/item-standard-dialog'
import {
  gatedConfirm,
  useActionGate,
} from 'components/curate/item-standard-gate'
import {
  formatAmount,
  formatEther,
} from 'components/curate/item-standard-format'
import { Notice } from 'components/curate/item-standard-notice'
import { PolicyButton } from '../policy-button'
import { typedAmountWei } from '../typed-amount'

/*
 * Contribute appeal fees to one side of a dispute. The side is the one the
 * case panel's funding band was pressed for ("Fund the challenger"), or
 * picked automatically when only one can still be funded; otherwise the
 * user chooses. The receipt shows what the side needs, what is already in,
 * and the exact contribution the slider selects.
 */

const RangeInput = styled.input`
  width: 100%;
  height: 24px;
  margin: 0;
  accent-color: var(--color-primary);
  cursor: pointer;
`

const AmountRow = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) 160px;
  gap: 12px;
  align-items: center;

  @media (max-width: 520px) {
    grid-template-columns: 1fr;
  }
`

const SideButton = styled(Button)`
  flex: 1 1 220px;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  height: auto;
  padding: 16px 18px;
  white-space: normal;
  text-align: left;
  justify-content: flex-start;

  small {
    color: var(--color-muted);
    font-size: var(--fs-small);
    line-height: var(--lh-small);
    font-weight: 400;
  }
`

interface CrowdfundModalProps {
  statusCode: number
  item: SubgraphItem
  fileURI?: string
  /**
   * The side to fund (PARTY.REQUESTER or CHALLENGER), when a button for it
   * opened the dialog: it is taken as the reader's pick, so the dialog
   * never asks and never moves to the other side by itself.
   */
  startSide?: number
  appealCost?: BigNumber
  /** The appeal cost could not be read: offer a retry, not a skeleton. */
  appealCostFailed?: boolean
  retryAppealCost?: () => void
  onCancel: () => void
  visible?: boolean
  title?: React.ReactNode
  [key: string]: unknown
}

const CrowdfundModal = ({
  statusCode,
  item,
  fileURI,
  startSide,
  appealCost,
  appealCostFailed,
  retryAppealCost,
  onCancel,
  visible,
}: CrowdfundModalProps) => {
  const { address: account } = useAccount()
  const publicClient = usePublicClient()
  const { data: walletClient } = useWalletClient()
  const {
    sharedStakeMultiplier,
    winnerStakeMultiplier,
    loserStakeMultiplier,
    MULTIPLIER_DIVISOR,
    tcrAddress,
  } = useContext(StandardTCRViewContext) || {}

  const [contributionShare, setContributionShare] = useState(1)
  const [amountText, setAmountText] = useState<string>()
  // A typed amount, in wei: sent as typed (capped at what is still needed),
  // never rounded to a share. Undefined while the slider sets the amount.
  const [typedWei, setTypedWei] = useState<BigNumber>()
  const [userSelectedSide, setUserSelectedSide] = useState<number | undefined>()
  const [phase, setPhase] = useState<SendPhase>()
  const isSubmitting = !!phase
  const nativeCurrency = useNativeCurrency()

  // The component stays mounted while the dialog is closed, so it is reset
  // on closing and every opening starts afresh: a side picked earlier may be
  // fully funded by then, and an amount typed was a share of what was still
  // needed at the time. (Closed, the dialog renders nothing, so the reset is
  // never seen.)
  useEffect(() => {
    if (visible) return
    setUserSelectedSide(undefined)
    setAmountText(undefined)
    setTypedWei(undefined)
    setContributionShare(1)
  }, [visible])

  // Picking a side removes the side buttons, and focus with them (to
  // <body>): hand it to the dialog, so the keyboard and screen readers
  // stay in it.
  const columnsRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (userSelectedSide === undefined) return
    columnsRef.current
      ?.closest<HTMLElement>('[role="dialog"]')
      ?.focus({ preventScroll: true })
  }, [userSelectedSide])

  const round = (item.requests?.[0]?.rounds?.[0] ?? {}) as SubgraphRound
  const {
    hasPaidRequester,
    hasPaidChallenger,
    ruling,
    amountPaidRequester,
    amountPaidChallenger,
  } = round

  const winner =
    ruling === SUBGRAPH_RULING.ACCEPT ? PARTY.REQUESTER : PARTY.CHALLENGER

  // Each side's deadline, shown where the funding happens (the hero's ring
  // is under the dialog): the loser funds only in the first half, where the
  // contracts' integer division puts it; the winner, or either side when
  // jurors refused to rule, until the end of the period.
  const now = useNow()
  const appealStart = Number(round.appealPeriodStart ?? 0)
  const appealEnd = Number(round.appealPeriodEnd ?? 0)
  const deadlineFor = (party: number) =>
    ruling !== SUBGRAPH_RULING.NONE && party !== winner
      ? appealStart + Math.floor((appealEnd - appealStart) / 2)
      : appealEnd
  const timeLeft = (party: number) => {
    const at = deadlineFor(party)
    return at > now ? `${formatDuration(at - now)} left` : 'time is up'
  }

  // Once one side is fully funded only the other can be funded (the
  // contract refuses more for a funded side), whatever the ruling: with no
  // ruling too, the dialog goes to the side still raising rather than
  // offering one with nothing left to fund.
  const autoSelectedSide = useMemo(() => {
    if (
      (hasPaidRequester && hasPaidChallenger) ||
      (!hasPaidRequester && !hasPaidChallenger)
    )
      return PARTY.NONE

    if (statusCode === STATUS_CODE.CROWDFUNDING_WINNER) return winner

    return !hasPaidRequester ? PARTY.REQUESTER : PARTY.CHALLENGER
  }, [hasPaidRequester, hasPaidChallenger, statusCode, winner])

  const side = useMemo(
    () => userSelectedSide || startSide || autoSelectedSide,
    [autoSelectedSide, startSide, userSelectedSide],
  )

  const { requiredForSide, amountStillRequired, potentialReward } =
    useRequiredFees({
      side,
      sharedStakeMultiplier,
      winnerStakeMultiplier,
      loserStakeMultiplier,
      item,
      MULTIPLIER_DIVISOR,
      appealCost,
    })

  const contribution = useMemo(() => {
    if (!amountStillRequired || !MULTIPLIER_DIVISOR) return undefined
    if (typedWei)
      return typedWei.gt(amountStillRequired) ? amountStillRequired : typedWei
    return amountStillRequired
      .mul(
        BigNumber.from(
          Math.round(
            contributionShare * MULTIPLIER_DIVISOR.toNumber(),
          ).toString(),
        ),
      )
      .div(MULTIPLIER_DIVISOR)
  }, [amountStillRequired, MULTIPLIER_DIVISOR, contributionShare, typedWei])

  const gate = useActionGate({
    verb: 'contribute',
    amount: contribution,
    needsAuth: false,
    pending: contribution ? undefined : 'Loading the appeal fees',
  })

  const isRegistration = item.status === CONTRACT_STATUS.REGISTRATION_REQUESTED
  const requesterLabel = isRegistration ? 'submitter' : 'requester'
  const sideName = side === PARTY.REQUESTER ? requesterLabel : 'challenger'

  // The dialog belongs to its side. Once that side is fully funded while it
  // is open (another backer finished it, read when the page refreshes after
  // a transaction), nothing is left to send there: it closes and says so,
  // as it does when the status moves on, rather than move to the other side
  // with the amount typed for this one.
  const sideFunded =
    (side === PARTY.REQUESTER && !!hasPaidRequester) ||
    (side === PARTY.CHALLENGER && !!hasPaidChallenger)
  useEffect(() => {
    if (!visible || isSubmitting || !sideFunded) return
    onCancel()
    infoToast(`The ${sideName}'s side is fully funded now.`)
  }, [visible, isSubmitting, sideFunded, onCancel, sideName])

  const crowdfundSide = async () => {
    if (
      !tcrAddress ||
      !account ||
      !walletClient ||
      !publicClient ||
      !contribution
    )
      return
    setPhase('wallet')
    try {
      const { request } = await simulateContract(wagmiConfig, {
        address: tcrAddress as Address,
        abi: _gtcr,
        functionName: 'fundAppeal',
        args: [item.itemID, side],
        value: BigInt(contribution.toString()),
        account,
      })

      const result = await wrapWithToast(
        () =>
          walletClient.writeContract(request).then((hash) => {
            setPhase('mining')
            return hash
          }),
        publicClient,
        { action: 'appeal', kind: 'standard', registry: tcrAddress },
      )

      if (result.status) onCancel()
    } catch (err) {
      console.error('Error funding appeal:', err)
      errorToast(parseWagmiError(err))
    }
    setPhase(undefined)
  }

  const loading =
    !sharedStakeMultiplier || !potentialReward || !MULTIPLIER_DIVISOR
  const needsSideChoice =
    (ruling === SUBGRAPH_RULING.NONE ||
      statusCode === STATUS_CODE.CROWDFUNDING) &&
    side === PARTY.NONE

  if (loading)
    return (
      <Dialog
        open={!!visible}
        onClose={onCancel}
        title="Contribute appeal fees"
      >
        {appealCostFailed && !appealCost ? (
          <Stack $gap={12}>
            <Notice tone="contested" role="alert">
              The court&apos;s appeal fee could not be read, so the amounts
              cannot be shown yet.
            </Notice>
            {retryAppealCost && (
              <Row>
                <Button
                  type="button"
                  $variant="secondary"
                  $size="sm"
                  onClick={retryAppealCost}
                >
                  Try again
                </Button>
              </Row>
            )}
          </Stack>
        ) : (
          <SkeletonBlock $height="120px" />
        )}
      </Dialog>
    )

  if (needsSideChoice)
    return (
      <Dialog
        open={!!visible}
        onClose={onCancel}
        title="Contribute appeal fees"
      >
        <Stack $gap={16}>
          <Body $muted>
            Pick a side. If it wins the dispute, its backers share the other
            side&apos;s fees.
          </Body>
          <Row $gap={12} $wrap $align="stretch">
            {[
              {
                party: PARTY.REQUESTER,
                name: requesterLabel,
                paid: hasPaidRequester,
              },
              {
                party: PARTY.CHALLENGER,
                name: 'challenger',
                paid: hasPaidChallenger,
              },
            ].map((option) => (
              <SideButton
                key={option.party}
                type="button"
                $variant="secondary"
                onClick={() => setUserSelectedSide(option.party)}
              >
                The {option.name}&apos;s side
                <small>
                  {ruling === SUBGRAPH_RULING.NONE
                    ? 'No decisive ruling'
                    : winner === option.party
                      ? 'Favoured by the current ruling'
                      : 'Against the current ruling'}
                  {' · '}
                  {option.paid
                    ? 'fully funded'
                    : `still raising · ${timeLeft(option.party)}`}
                </small>
              </SideButton>
            ))}
          </Row>
        </Stack>
      </Dialog>
    )

  const amountPaid =
    side === PARTY.REQUESTER ? amountPaidRequester : amountPaidChallenger
  const maxAmount = amountStillRequired ? formatEther(amountStillRequired) : '0'
  const amountValue =
    amountText ??
    (amountStillRequired && contribution ? formatEther(contribution) : '0')
  const reward =
    potentialReward && contribution
      ? potentialReward
          .mul(BigNumber.from(Math.ceil(contributionShare * 10000) || 1))
          .div(10000)
      : undefined

  const setShareFromAmount = (text: string) => {
    setAmountText(text)
    if (
      !amountStillRequired ||
      !MULTIPLIER_DIVISOR ||
      amountStillRequired.isZero()
    )
      return
    // Text that cannot be read sets zero, never the previous amount: the
    // button sends only what the field shows.
    const wei = typedAmountWei(text)
    setTypedWei(wei)
    // The share only drives the slider and the reward estimate.
    setContributionShare(
      wei.gte(amountStillRequired)
        ? 1
        : wei.mul(MULTIPLIER_DIVISOR).div(amountStillRequired).toNumber() /
            MULTIPLIER_DIVISOR.toNumber(),
    )
  }

  const total = formatAmount(contribution, nativeCurrency)
  const receipt: ReceiptLine[] = [
    {
      label: `Required for the ${sideName}`,
      value: formatAmount(requiredForSide, nativeCurrency),
    },
    {
      label: 'Already funded',
      value: formatAmount(amountPaid, nativeCurrency),
    },
    {
      label: 'Still needed',
      value: formatAmount(amountStillRequired, nativeCurrency),
    },
    {
      label: `The ${sideName} funds until`,
      value: `${formatAbsolute(deadlineFor(side))} · ${timeLeft(side)}`,
    },
    {
      label: 'Your share of what is needed',
      value: `${Math.round(contributionShare * 1000) / 10}%`,
    },
  ]
  const steps: OutcomeStep[] = [
    {
      title: `You contribute ${total} now`,
      body: `It funds the ${sideName}'s appeal. Contributions stay locked until the request is resolved; then they are paid out, or reimbursed if the appeal was not fully funded, with Withdraw rewards on this page.`,
    },
    {
      title: `The ${sideName} wins the dispute`,
      body: `Once the final ruling is in, after any further appeal, you get your contribution back plus a share of the other side's fees: up to ${formatAmount(
        reward,
        nativeCurrency,
      )}.`,
    },
    {
      title: `The ${sideName} loses the dispute`,
      branch: true,
      body: 'Your contribution goes to the funders of the winning side.',
    },
    {
      title: 'Jurors finally refuse to rule',
      branch: true,
      body: "Every backer of this round gets back their contribution, less a share of the court's fee.",
    },
    {
      title: 'The appeal is not fully funded on both sides',
      branch: true,
      body: 'There is no new round: the side that fully funded wins, or the current ruling stands if neither did. Contributions are reimbursed.',
    },
  ]

  return (
    <Dialog
      open={!!visible}
      onClose={onCancel}
      title={`Fund the ${sideName}'s appeal`}
      eyebrow="Contribute appeal fees"
      width="lg"
    >
      <DialogColumns ref={columnsRef}>
        <Stack $gap={16}>
          <Body>
            Choose how much of the remaining {maxAmount} {nativeCurrency} you
            contribute. If the {sideName} wins the dispute, contributors share
            the other side&apos;s fees in proportion to what they put in.
          </Body>
          <div>
            <PolicyButton fileURI={fileURI}>
              <CurateIcon name="policy" size={14} />
              Read the listing policy
            </PolicyButton>
          </div>
          <Stack $gap={8}>
            <Label>Your contribution</Label>
            <AmountRow>
              <RangeInput
                type="range"
                min={0}
                max={1}
                step={0.001}
                value={contributionShare}
                aria-label="Share of the remaining amount"
                onChange={(event) => {
                  setAmountText(undefined)
                  setTypedWei(undefined)
                  setContributionShare(Number(event.currentTarget.value))
                }}
              />
              <Row $gap={8}>
                <TextInput
                  type="number"
                  // A wheel over the focused field would change the amount.
                  onWheel={(event) => event.currentTarget.blur()}
                  inputMode="decimal"
                  min={0}
                  max={maxAmount}
                  step="0.01"
                  value={amountValue}
                  aria-label={`Contribution in ${nativeCurrency}`}
                  onChange={(event) =>
                    setShareFromAmount(event.currentTarget.value)
                  }
                />
                <Data $muted>{nativeCurrency}</Data>
              </Row>
            </AmountRow>
          </Stack>
        </Stack>
        <Stack $gap={12}>
          <WhatHappensNext
            receipt={receipt}
            total={total}
            steps={steps}
            {...gatedConfirm(gate, {
              label: 'Contribute',
              onConfirm: crowdfundSide,
              disabled:
                !gate.ready ||
                isSubmitting ||
                !contribution ||
                contribution.isZero(),
              blocker:
                gate.blocker ??
                (contribution && contribution.isZero()
                  ? 'Choose an amount above zero'
                  : undefined),
              loading: isSubmitting,
              loadingLabel: sendPhaseLabel(phase),
            })}
            policy={`Amounts are in ${nativeCurrency}. Appeal fees are set by the list's stake multipliers and the court's arbitration cost.`}
          />
          {!gate.fix && gate.controls && (
            <Row $justify="flex-end" $wrap>
              {gate.controls}
            </Row>
          )}
        </Stack>
      </DialogColumns>
    </Dialog>
  )
}

export default CrowdfundModal
