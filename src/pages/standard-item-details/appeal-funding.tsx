import React, { useContext } from 'react'
import type { BigNumber } from 'ethers'
import { PARTY, SUBGRAPH_RULING } from 'utils/item-status'
import { StandardTCRViewContext } from 'contexts/standard-tcr-view-context'
import useRequiredFees from 'hooks/required-fees'
import useNativeCurrency from 'hooks/native-currency'
import { WindowRing } from 'components/curate/item-standard-window-ring'
import { AppealFundingBand } from 'components/curate/appeal-funding-band'
import { fundingSides } from 'components/curate/appeal-funding-sides'
import {
  formatAmount,
  formatEther,
  groupThousands,
} from 'components/curate/item-standard-format'
import { WindowPanel } from 'pages/standard-item-details/item-window'
import {
  appealFunding,
  capitalize,
  type StandardRequest,
  type RequestFacts,
} from 'pages/standard-item-details/request-facts'

// Who still has to fund lives with the request's other facts, so a module
// without React (party-notice.ts) reads it too; kept importable from here.
export {
  appealFunding,
  type AppealFunding,
} from 'pages/standard-item-details/request-facts'

/**
 * The hero's clock for Standard entries, with the appeal ring
 * pointed at the side that still has to fund.
 */
export const AppealWindowPanel = ({
  item,
  request,
  statusCode,
  facts,
  now,
}: {
  item: SubgraphItem
  request: StandardRequest
  statusCode: number
  facts: RequestFacts
  now: number
}) => {
  const funding = appealFunding(request, facts, statusCode)
  if (!funding)
    return (
      <WindowPanel
        item={item}
        request={request}
        statusCode={statusCode}
        facts={facts}
        now={now}
      />
    )

  const { appealStart, appealEnd, appealHalf, loserName, winnerName } = facts
  const decisive = facts.currentRuling !== SUBGRAPH_RULING.NONE
  return (
    <WindowRing
      title="Appeal period"
      start={appealStart}
      end={appealEnd}
      deadline={funding.deadline}
      now={now}
      tone="contested"
      verb={`left for the ${funding.pending} to fund`}
      ends={
        decisive
          ? [
              {
                label: `${capitalize(loserName)} funded by`,
                at: appealHalf,
                marker: true,
              },
              { label: `${capitalize(winnerName)} funds by`, at: appealEnd },
            ]
          : [
              { label: 'Opened', at: appealStart },
              {
                label: `${capitalize(funding.pending)} funds by`,
                at: appealEnd,
              },
            ]
      }
    />
  )
}

/**
 * Appeal funding for Standard entries, as the live case panel's band: each
 * side's share of its appeal fee, its deadline and a button that opens the
 * funding dialog on that side. Mount it only while an appeal can be
 * funded; it draws nothing until the court's appeal fee is known.
 */
export const StandardAppealFunding = ({
  item,
  facts,
  appealCost,
  now,
  chainTime,
  onFund,
}: {
  item: SubgraphItem
  facts: RequestFacts
  appealCost?: BigNumber
  /** Unix seconds by the device's clock: the countdowns. */
  now: number
  /** Unix seconds by the chain's clock: which side can still be funded. */
  chainTime: number
  /** Opens the funding dialog on this party (PARTY.REQUESTER or CHALLENGER). */
  onFund: (party: number) => void
}) => {
  const {
    sharedStakeMultiplier,
    winnerStakeMultiplier,
    loserStakeMultiplier,
    MULTIPLIER_DIVISOR,
  } = useContext(StandardTCRViewContext) || {}
  const currency = useNativeCurrency()
  const fees = {
    sharedStakeMultiplier,
    winnerStakeMultiplier,
    loserStakeMultiplier,
    item,
    MULTIPLIER_DIVISOR,
    appealCost,
  }
  const requester = useRequiredFees({ side: PARTY.REQUESTER, ...fees })
  const challenger = useRequiredFees({ side: PARTY.CHALLENGER, ...fees })

  const round = item?.requests?.[0]?.rounds?.[0]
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
        requesterName: facts.requesterName,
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
        figure: (value) => groupThousands(formatEther(value)),
        amount: (value) => formatAmount(value, currency),
      }}
      now={now}
      onFund={onFund}
    />
  )
}
