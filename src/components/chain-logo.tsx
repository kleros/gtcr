import React from 'react'
import NetworkLogo from './network-logo'

/** The logo of a chain Curate runs on, by its number. */
const ChainLogo = ({
  chainId,
  size = 18,
}: {
  chainId: number
  size?: number
}) => <NetworkLogo network={`eip155:${chainId}`} size={size} />

export default ChainLogo
