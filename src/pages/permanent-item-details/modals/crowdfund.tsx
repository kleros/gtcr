import React, { useEffect, useMemo, useState } from 'react'
import styled from 'styled-components'
import { ethers, BigNumber } from 'ethers'
import { useAccount, usePublicClient, useWalletClient } from 'wagmi'
import { simulateContract } from '@wagmi/core'
import _gtcr from 'assets/abis/PermanentGTCR.json'
import ListingCriteriaLink from 'components/listing-criteria-link'
import useNativeCurrency from 'hooks/native-currency'
import useNow from 'hooks/use-now'
import { formatAbsolute, formatDuration } from 'utils/time'
import useNativeBalance from 'hooks/use-native-balance'
import useRequiredFees from 'hooks/required-fees'
import {
  PARTY,
  STATUS_CODE,
  SUBGRAPH_RULING,
} from 'utils/permanent-item-status'
import { wrapWithToast, errorToast, infoToast } from 'utils/wrap-with-toast'
import { parseWagmiError } from 'utils/parse-wagmi-error'
import { normalizeDecimalInput } from 'utils/decimal-input'
import { wagmiConfig } from 'config/wagmi'
import {
  Body,
  Button,
  ChipButton,
  Label,
  Row,
  Small,
  Stack,
  TextInput,
} from 'components/curate/primitives'
import {
  WhatHappensNext,
  sendPhaseLabel,
  type SendPhase,
} from 'components/curate/what-happens-next'
import { LaneBar } from 'components/curate/lane-bar'
import { sideHue } from 'components/curate/dispute-jury'
import { sharePercent } from 'components/curate/appeal-funding-sides'
import {
  DialogColumns,
  GateHelper,
  ModalShell,
  ModalSkeleton,
  PolicyText,
  nativeText,
  useActionGate,
} from './shell'

/*
 * Fund one side of an appeal on a Stake Curate dispute. Contributions are in
 * the chain's native currency; backers of the side that wins the dispute
 * (its final ruling) get their money back plus a share of the other side's
 * funding. A button in the case panel's funding band opens it on its side
 * ("Fund the challenger"); the hero's button opens it on the side that can
 * still fund, or lets the reader pick.
 */

const { formatEther, parseEther } = ethers.utils

const MULTIPLIER_DIVISOR = 10_000

const Range = styled.input`
  width: 100%;
  accent-color: var(--color-primary);
`

/* The amount in the field, the currency as a suffix inside it. */
const AmountField = styled.div`
  position: relative;

  input {
    padding-right: 72px;
    font-variant-numeric: tabular-nums;
  }

  span {
    position: absolute;
    top: 50%;
    right: 14px;
    color: var(--color-faint);
    font-size: var(--fs-small);
    line-height: var(--lh-small);
    font-weight: 500;
    transform: translateY(-50%);
    pointer-events: none;
  }
`

/* The side being funded: how much of its fee is raised so far. */
const SideBlock = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 16px;
  border: 1px solid var(--glass-border);
  border-radius: var(--radius);
  background: var(--color-raised);
`

const SideShare = styled.span`
  color: var(--color-text);
  font-family: var(--font-figure);
  font-size: 26px;
  line-height: 1;
  font-weight: 500;
  letter-spacing: -0.03em;
  font-variant-numeric: tabular-nums;
`

interface CrowdfundModalProps {
  statusCode: number
  item: SubgraphItem
  fileURI?: string
  /**
   * The side to fund (PARTY.REQUESTER or CHALLENGER), when a button for it
   * opened the dialog: it is taken as the reader's pick, so the dialog
   * never moves to the other side by itself.
   */
  startSide?: number
  appealCost?: BigNumber
  /** The appeal cost could not be read, even after retrying. */
  appealCostFailed?: boolean
  onRetryAppealCost?: () => void
  onCancel: () => void
  visible?: boolean
  title?: React.ReactNode
  [key: string]: unknown
}

const toBigNumber = (value: unknown): BigNumber | undefined =>
  value === null || value === undefined
    ? undefined
    : BigNumber.from(String(value))

const capitalize = (text: string) =>
  text ? text.charAt(0).toUpperCase() + text.slice(1) : text

const sideName = (side: number) =>
  side === PARTY.REQUESTER ? 'submitter' : 'challenger'

const CrowdfundModal = ({
  statusCode,
  item,
  fileURI,
  startSide,
  appealCost,
  appealCostFailed,
  onRetryAppealCost,
  onCancel,
  visible = false,
  title,
}: CrowdfundModalProps) => {
  const { address: account } = useAccount()
  const publicClient = usePublicClient()
  const { data: walletClient } = useWalletClient()
  const registry = item?.registry
  const tcrAddress = registry?.id
  const sharedStakeMultiplier = toBigNumber(registry?.sharedStakeMultiplier)
  const winnerStakeMultiplier = toBigNumber(registry?.winnerStakeMultiplier)
  const loserStakeMultiplier = toBigNumber(registry?.loserStakeMultiplier)

  const [contributionShare, setContributionShare] = useState(1)
  // What the amount field shows while being typed; null follows the slider.
  const [contributionInput, setContributionInput] = useState<string | null>(
    null,
  )
  // A typed amount, in wei: sent as typed (capped at what is still needed),
  // never rounded to a share. Undefined while the slider sets the amount.
  const [typedWei, setTypedWei] = useState<BigNumber>()
  const [userSelectedSide, setUserSelectedSide] = useState<number>()
  // In the wallet, then being mined: the confirm says which.
  const [fundPhase, setFundPhase] = useState<SendPhase>()
  const isSubmitting = !!fundPhase
  const nativeCurrency = useNativeCurrency()
  const { balance: nativeBalance } = useNativeBalance()
  const gate = useActionGate('fund an appeal')

  // The component stays mounted while the dialog is closed, so it is reset
  // on closing and every opening starts afresh, as on Standard: a
  // side picked earlier may be fully funded by then (with the picker hidden,
  // the other side could not be chosen), and an amount typed was a share of
  // what was still needed at the time.
  useEffect(() => {
    if (visible) return
    setUserSelectedSide(undefined)
    setContributionInput(null)
    setTypedWei(undefined)
    setContributionShare(1)
  }, [visible])

  const round = item.challenges?.[0]?.rounds?.[0]
  const {
    hasPaidRequester = false,
    hasPaidChallenger = false,
    ruling,
    amountPaidRequester,
    amountPaidChallenger,
  } = round ?? {}

  const winner =
    ruling === SUBGRAPH_RULING.ACCEPT ? PARTY.REQUESTER : PARTY.CHALLENGER

  // Each side's deadline, shown where the funding happens (the hero's ring
  // is under the dialog): the loser funds only in the first half, where the
  // contract's integer division puts it; the winner, or either side when
  // jurors refused to rule, until the end of the period.
  const now = useNow()
  const appealStart = Number(round?.appealPeriodStart ?? 0)
  const appealEnd = Number(round?.appealPeriodEnd ?? 0)
  const deadlineFor = (party: number) =>
    ruling !== SUBGRAPH_RULING.NONE && party !== winner
      ? appealStart + Math.floor((appealEnd - appealStart) / 2)
      : appealEnd
  const timeLeft = (party: number) => {
    const at = deadlineFor(party)
    return at > now ? `${formatDuration(at - now)} left` : 'time is up'
  }

  // Once one side is fully funded only the other can be funded (the
  // contract refuses a second contribution to a funded side), whatever the
  // ruling.
  const autoSelectedSide = useMemo(() => {
    if (
      (hasPaidRequester && hasPaidChallenger) ||
      (!hasPaidRequester && !hasPaidChallenger)
    )
      return PARTY.NONE

    if (
      ruling !== SUBGRAPH_RULING.NONE &&
      statusCode === STATUS_CODE.CROWDFUNDING_WINNER
    )
      return winner

    return hasPaidRequester ? PARTY.CHALLENGER : PARTY.REQUESTER
  }, [ruling, hasPaidRequester, hasPaidChallenger, statusCode, winner])

  const side = userSelectedSide ?? startSide ?? autoSelectedSide
  // A side's button in the case panel's funding band is the reader's pick:
  // the dialog goes straight to it, as on Standard, and asks no more.
  const canPickSide =
    startSide === undefined &&
    (ruling === SUBGRAPH_RULING.NONE ||
      statusCode === STATUS_CODE.CROWDFUNDING) &&
    autoSelectedSide === PARTY.NONE

  // The dialog belongs to its side. Once that side is fully funded while it
  // is open (another backer finished it, read when the page refreshes after
  // a transaction), nothing is left to send there: it closes and says so,
  // rather than move to the other side with the amount typed for this one.
  const sideFunded =
    (side === PARTY.REQUESTER && hasPaidRequester) ||
    (side === PARTY.CHALLENGER && hasPaidChallenger)
  useEffect(() => {
    if (!visible || isSubmitting || !sideFunded) return
    onCancel()
    infoToast(`The ${sideName(side)}'s side is fully funded now.`)
  }, [visible, isSubmitting, sideFunded, onCancel, side])

  const { requiredForSide, amountStillRequired, potentialReward } =
    useRequiredFees({
      side,
      sharedStakeMultiplier,
      winnerStakeMultiplier,
      loserStakeMultiplier,
      item,
      MULTIPLIER_DIVISOR: BigNumber.from(MULTIPLIER_DIVISOR),
      appealCost,
    })

  const close = () => onCancel()

  if (!sharedStakeMultiplier || !round)
    return (
      <ModalShell
        open={visible}
        title={title ?? 'Fund an appeal'}
        eyebrow="Contribute appeal fees"
        onClose={close}
      >
        <ModalSkeleton />
      </ModalShell>
    )

  // Every amount below derives from the appeal cost the arbitrator reports:
  // wait for it, or say the read failed and offer to read it again, rather
  // than claim there is nothing to fund.
  if (!appealCost)
    return (
      <ModalShell
        open={visible}
        title={title ?? 'Fund an appeal'}
        eyebrow="Contribute appeal fees"
        onClose={close}
      >
        {appealCostFailed ? (
          <Stack $gap={12}>
            <Body $muted>
              The appeal cost could not be read from the arbitrator.
            </Body>
            {onRetryAppealCost && (
              <Row>
                <Button
                  type="button"
                  $variant="secondary"
                  onClick={onRetryAppealCost}
                >
                  Try again
                </Button>
              </Row>
            )}
          </Stack>
        ) : (
          <ModalSkeleton />
        )}
      </ModalShell>
    )

  const sidePaid = (party: number) =>
    BigNumber.from(
      String(
        party === PARTY.REQUESTER
          ? (amountPaidRequester ?? 0)
          : (amountPaidChallenger ?? 0),
      ),
    )

  const pickSide = (
    <Stack $gap={12}>
      <Body>
        {ruling === SUBGRAPH_RULING.NONE
          ? 'The jurors did not give a decisive ruling. Whichever side you fund, the other must fund too or lose the dispute.'
          : 'Pick the side you want to back.'}
      </Body>
      <Row $gap={8} $wrap>
        {[PARTY.REQUESTER, PARTY.CHALLENGER].map((party) => (
          <ChipButton
            key={party}
            type="button"
            $selected={side === party}
            onClick={(event) => {
              // The first pick swaps the dialog's layout, and this button
              // goes with it: focus moves to the dialog, not to the page.
              if (side === PARTY.NONE)
                event.currentTarget
                  .closest<HTMLElement>('[role="dialog"]')
                  ?.focus({ preventScroll: true })
              // An amount typed for one side is not meant for the other.
              setUserSelectedSide(party)
              setContributionInput(null)
              setTypedWei(undefined)
              setContributionShare(1)
            }}
          >
            {sideName(party)} · {timeLeft(party)}
          </ChipButton>
        ))}
      </Row>
    </Stack>
  )

  if (side === PARTY.NONE || !requiredForSide || !amountStillRequired)
    return (
      <ModalShell
        open={visible}
        title={title ?? 'Fund an appeal'}
        eyebrow="Contribute appeal fees"
        onClose={close}
      >
        {canPickSide ? (
          pickSide
        ) : (
          <Body $muted>There is nothing to fund on this round right now.</Body>
        )}
      </ModalShell>
    )

  const contribution = typedWei
    ? typedWei.gt(amountStillRequired)
      ? amountStillRequired
      : typedWei
    : amountStillRequired
        .mul(BigNumber.from(Math.round(contributionShare * MULTIPLIER_DIVISOR)))
        .div(MULTIPLIER_DIVISOR)
  const reward = (potentialReward ?? BigNumber.from(0))
    .mul(BigNumber.from(Math.ceil(contributionShare * MULTIPLIER_DIVISOR) || 1))
    .div(MULTIPLIER_DIVISOR)
  const insufficientBalance =
    nativeBalance !== undefined &&
    nativeBalance < BigInt(contribution.toString())
  const amountPaid = sidePaid(side)
  const stillNeededNumber = Number(formatEther(amountStillRequired))

  const crowdfundSide = async () => {
    if (!walletClient || !publicClient || !tcrAddress) return
    setFundPhase('wallet')
    try {
      const { request } = await simulateContract(wagmiConfig, {
        address: tcrAddress,
        abi: _gtcr,
        functionName: 'fundAppeal',
        args: [item.itemID, side],
        value: BigInt(contribution.toString()),
        account,
      })

      const result = await wrapWithToast(
        () =>
          walletClient.writeContract(request).then((hash) => {
            setFundPhase('mining')
            return hash
          }),
        publicClient,
        { action: 'appeal', kind: 'stake', registry: tcrAddress },
      )

      if (result.status) onCancel()
    } catch (err) {
      console.error('Error contributing fees:', err)
      errorToast(parseWagmiError(err))
    }
    setFundPhase(undefined)
  }

  const blocker = !gate.ready
    ? gate.blocker
    : contribution.isZero()
      ? 'Choose an amount above zero'
      : insufficientBalance
        ? `Not enough ${nativeCurrency}`
        : undefined

  const contributionText = nativeText(contribution, nativeCurrency)
  const name = sideName(side)

  const fundedShare = requiredForSide.isZero()
    ? 0
    : Math.min(
        1,
        amountPaid.mul(MULTIPLIER_DIVISOR).div(requiredForSide).toNumber() /
          MULTIPLIER_DIVISOR,
      )
  // The figure and the bar the case panel's band draws for this side, so
  // the two agree: a side the contract counts funded is drawn full.
  const sidePaidFull =
    side === PARTY.REQUESTER ? hasPaidRequester : hasPaidChallenger
  const fundedPercent = sharePercent({
    funded: sidePaidFull,
    share: fundedShare,
  })
  const barShare = sidePaidFull ? 1 : fundedShare

  return (
    <ModalShell
      open={visible}
      title={title ?? `Fund the ${name}'s appeal`}
      eyebrow="Contribute appeal fees"
      onClose={close}
      width="lg"
    >
      <DialogColumns>
        <Stack $gap={16}>
          {canPickSide && pickSide}
          <SideBlock
            role="group"
            aria-label={`${capitalize(name)} side: ${fundedPercent}% of its appeal fee raised, ${nativeText(amountPaid, nativeCurrency)} of ${nativeText(requiredForSide, nativeCurrency)}`}
          >
            <Row $justify="space-between" $gap={12} $align="baseline">
              <Label>{name} side</Label>
              <SideShare>{fundedPercent}%</SideShare>
            </Row>
            {/* The bar the case panel's funding band draws for this side:
                its hue, the fee raised lit, the rest still to raise dashed. */}
            <LaneBar
              runs={[
                { key: 'raised', weight: barShare, hue: sideHue(side) },
                {
                  key: 'needed',
                  weight: 1 - barShare,
                  hue: sideHue(side),
                  dashed: true,
                },
              ]}
              armed
              speed={900}
            />
            <Small $muted>
              {nativeText(amountPaid, nativeCurrency)} of{' '}
              {nativeText(requiredForSide, nativeCurrency)} raised · still
              needed {nativeText(amountStillRequired, nativeCurrency)}
            </Small>
          </SideBlock>

          <Stack $gap={8}>
            <Label>Your contribution</Label>
            <Range
              type="range"
              min={0}
              max={1}
              step={0.001}
              value={contributionShare}
              aria-label="Share of the amount still needed"
              onChange={(event) => {
                setContributionShare(Number(event.target.value))
                setContributionInput(null)
                setTypedWei(undefined)
              }}
            />
            <AmountField>
              <TextInput
                type="number"
                // A wheel over the focused field would change the amount.
                onWheel={(event) => event.currentTarget.blur()}
                min={0}
                max={stillNeededNumber}
                step={0.01}
                // The exact amount, as on Standard: rounded, the
                // figure typed back would fall short of funding the side.
                value={contributionInput ?? formatEther(contribution)}
                aria-label={`Contribution in ${nativeCurrency}`}
                onChange={(event) => {
                  // The field keeps what was typed, so "0." is not
                  // rewritten mid-entry. The text is read as wei, never
                  // through a float: what is still needed, or more, funds
                  // the side in full.
                  const text = event.target.value
                  setContributionInput(text)
                  if (amountStillRequired.isZero()) return
                  // Text that is not an amount (an empty field, a negative,
                  // 1e-3, more than 18 decimals) counts as zero, as typing 0
                  // does: the confirm waits for an amount it can read and
                  // never sends the one set before.
                  let weiAmount = BigNumber.from(0)
                  try {
                    const parsed = parseEther(normalizeDecimalInput(text))
                    if (!parsed.isNegative()) weiAmount = parsed
                  } catch {
                    // Not an amount: zero until it is one.
                  }
                  setTypedWei(weiAmount)
                  // The share only drives the slider and the reward
                  // estimate; the amount sent is the one typed.
                  setContributionShare(
                    weiAmount.gte(amountStillRequired)
                      ? 1
                      : weiAmount
                          .mul(MULTIPLIER_DIVISOR)
                          .div(amountStillRequired)
                          .toNumber() / MULTIPLIER_DIVISOR,
                  )
                }}
                onBlur={() => setContributionInput(null)}
              />
              <span aria-hidden>{nativeCurrency}</span>
            </AmountField>
          </Stack>
        </Stack>

        <Stack $gap={12}>
          <WhatHappensNext
            receipt={[
              {
                label: `Required for the ${name}`,
                value: nativeText(requiredForSide, nativeCurrency),
              },
              {
                label: 'Already funded',
                value: nativeText(amountPaid, nativeCurrency),
              },
              {
                label: `The ${name} funds until`,
                value: `${formatAbsolute(deadlineFor(side))} · ${timeLeft(side)}`,
              },
            ]}
            total={contributionText}
            steps={[
              {
                title: `You fund the ${name}'s side`,
                body: `${contributionText} counts toward the ${nativeText(amountStillRequired, nativeCurrency)} still needed before the appeal deadline.`,
              },
              {
                title: `The ${name} wins the dispute`,
                body: `Once the final ruling is in, after any further appeal, you get your ${contributionText} back plus a share of the other side's funding: up to ${nativeText(reward, nativeCurrency)} for this contribution.`,
              },
              {
                title: `The ${name} loses the dispute`,
                branch: true,
                body: 'Your contribution goes to the backers of the winning side.',
              },
              {
                title: 'Jurors finally refuse to rule',
                branch: true,
                body: "Every backer of this round gets back their contribution, less a share of the court's fee.",
              },
              {
                title: 'Only one side is fully funded',
                branch: true,
                body: 'That side wins without a new round, whatever the current ruling. Every contribution to this round, on either side, comes back after the ruling: a Kleros bot sends it.',
              },
              {
                title: 'Neither side is fully funded',
                branch: true,
                body: 'The current ruling stands. Every contribution to this round comes back after the ruling: a Kleros bot sends it.',
              },
            ]}
            confirmLabel={`Fund the ${name}`}
            onConfirm={crowdfundSide}
            confirmDisabled={Boolean(blocker)}
            confirmBlocker={blocker}
            loading={isSubmitting}
            loadingLabel={sendPhaseLabel(fundPhase)}
            policy={
              fileURI ? (
                <>
                  Jurors decide against the{' '}
                  <ListingCriteriaLink fileURI={fileURI}>
                    <PolicyText as="span">listing policy</PolicyText>
                  </ListingCriteriaLink>
                  .
                </>
              ) : undefined
            }
          />
          <GateHelper gate={gate} caption={false} />
        </Stack>
      </DialogColumns>
    </ModalShell>
  )
}

export default CrowdfundModal
