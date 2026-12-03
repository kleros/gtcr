import React from 'react'
import { BigNumber } from 'ethers'
import useNativeCurrency from 'hooks/native-currency'
import useRequiredFees from 'hooks/required-fees'
import { PARTY } from 'utils/permanent-item-status'
import { AppealFundingBand } from 'components/curate/appeal-funding-band'
import { fundingSides } from 'components/curate/appeal-funding-sides'
import { exactAmount, nativeText } from './modals/shell'
import type { StakeFacts } from './facts'

/*
 * Appeal funding for Stake entries, as the live case panel's band: each
 * side's share of its appeal fee, its deadline and a button that opens the
 * funding dialog on that side (components/curate/appeal-funding-band.tsx).
 * It used to be a card in the rail beside the history. Mount it only while
 * an appeal can be funded; it draws nothing until the court's appeal fee is
 * known.
 */

const MULTIPLIER_DIVISOR = BigNumber.from(10_000)

const toBigNumber = (value: unknown): BigNumber | undefined =>
  value === null || value === undefined
    ? undefined
    : BigNumber.from(String(value))

export const StakeAppealFunding = ({
  item,
  registry,
  facts,
  appealCost,
  now,
  chainTime,
  onFund,
}: {
  item: SubgraphItem
  registry: SubgraphRegistry
  facts: StakeFacts
  appealCost?: BigNumber
  /** Unix seconds by the device's clock: the countdowns. */
  now: number
  /** Unix seconds by the chain's clock: which side can still be funded. */
  chainTime: number
  /** Opens the funding dialog on this party (PARTY.REQUESTER or CHALLENGER). */
  onFund: (party: number) => void
}) => {
  const currency = useNativeCurrency()
  const fees = {
    sharedStakeMultiplier: toBigNumber(registry?.sharedStakeMultiplier),
    winnerStakeMultiplier: toBigNumber(registry?.winnerStakeMultiplier),
    loserStakeMultiplier: toBigNumber(registry?.loserStakeMultiplier),
    item,
    MULTIPLIER_DIVISOR,
    appealCost,
  }
  const requester = useRequiredFees({ side: PARTY.REQUESTER, ...fees })
  const challenger = useRequiredFees({ side: PARTY.CHALLENGER, ...fees })

  const round = facts.round
  if (
    !facts.appealable ||
    !round ||
    !requester.requiredForSide ||
    !requester.potentialReward ||
    !challenger.requiredForSide ||
    !challenger.potentialReward
  )
    return null

  return (
    <AppealFundingBand
      sides={fundingSides({
        round,
        // A Stake entry is only ever defended by its submitter.
        requesterName: 'submitter',
        requester: {
          required: requester.requiredForSide,
          reward: requester.potentialReward,
        },
        challenger: {
          required: challenger.requiredForSide,
          reward: challenger.potentialReward,
        },
        chainTime,
      })}
      format={{
        figure: (value) => exactAmount(value),
        amount: (value) => nativeText(value, currency),
      }}
      now={now}
      onFund={onFund}
    />
  )
}
