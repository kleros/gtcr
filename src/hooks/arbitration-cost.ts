import { useMemo } from 'react'
import { ethers, BigNumber } from 'ethers'
import { useDebounce } from 'use-debounce'
import { useQuery } from '@tanstack/react-query'
import { abi as _arbitrator } from '@kleros/erc-792/build/contracts/IArbitrator.json'
import { isETHAddress } from 'utils/string'

/**
 * What an arbitrator charges for a dispute. An address being typed (the
 * launch wizard's) is asked about once the typing pauses; the first whole one
 * is asked about at once, so a list's deposits never wait for nothing.
 */
const useArbitrationCost = ({
  address: inputAddress,
  arbitratorExtraData: inputArbitratorExtraData,
  library,
  typed = true,
}: {
  address?: string
  arbitratorExtraData?: string
  library?: EthersLibrary | null
  /** The address may still be being typed; false where it is read from a list. */
  typed?: boolean
}) => {
  const [settledAddress] = useDebounce(inputAddress, 1000)
  const [settledExtraData] = useDebounce(inputArbitratorExtraData, 1000)
  const address = typed
    ? settledAddress ||
      (inputAddress && isETHAddress(inputAddress) ? inputAddress : undefined)
    : inputAddress
  const arbitratorExtraData =
    (typed && settledExtraData) || inputArbitratorExtraData

  const { data: arbitrationCost, error } = useQuery<BigNumber>({
    queryKey: ['arbitrationCost', address, arbitratorExtraData],
    queryFn: async () => {
      const arbitrator = new ethers.Contract(address!, _arbitrator, library!)
      return arbitrator.arbitrationCost(arbitratorExtraData!)
    },
    enabled: !!address && !!library && !!arbitratorExtraData,
    staleTime: 5 * 60 * 1000, // 5 minutes
  })

  return useMemo(() => ({ arbitrationCost, error }), [arbitrationCost, error])
}

export default useArbitrationCost
