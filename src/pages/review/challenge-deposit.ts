import { ethers, type BigNumber } from 'ethers'
import { useQuery } from '@tanstack/react-query'
import _GTCRView from 'assets/abis/LightGeneralizedTCRView.json'
import { standardGtcrViewAddresses } from 'config/tcr-addresses'
import { useEthersProvider } from 'hooks/ethers-adapters'
import { useChallengeCost } from 'pages/standard-item-details/challenge-cost'
import type { OpenEntry } from './data'

interface ListFigures {
  arbitrator: string
  arbitratorExtraData: string
  arbitrationCost: BigNumber
  submissionChallengeBaseDeposit: BigNumber
  removalChallengeBaseDeposit: BigNumber
}

/**
 * What a challenge of this entry sends, from the list's contract: the same
 * read and the same rule as the entry page's dialog, which is where the
 * challenge is made.
 */
export const useChallengeDeposit = (
  entry: OpenEntry,
): { deposit?: BigNumber; failed: boolean; retry: () => void } => {
  const library = useEthersProvider({ chainId: entry.chainId })
  const view = standardGtcrViewAddresses[entry.chainId]
  const query = useQuery({
    // The list page's own key (hooks/standard-tcr-view.ts).
    queryKey: ['arbitrableTCRData', 'standard', entry.registry, entry.chainId],
    queryFn: async () => {
      const data = (await new ethers.Contract(
        view!,
        _GTCRView,
        library!,
      ).fetchArbitrable(entry.registry)) as ListFigures
      return { ...data, tcrAddress: entry.registry }
    },
    enabled: !!library && !!view,
    staleTime: 5 * 60_000,
  })
  const list = query.data
  const { total } = useChallengeCost({
    request: entry,
    isRemoval: entry.removal,
    list: list && {
      ...list,
      submissionChallengeDeposit: list.submissionChallengeBaseDeposit.add(
        list.arbitrationCost,
      ),
      removalChallengeDeposit: list.removalChallengeBaseDeposit.add(
        list.arbitrationCost,
      ),
    },
  })
  return {
    deposit: total,
    failed: (query.isError && !list) || !view,
    retry: () => void query.refetch(),
  }
}
