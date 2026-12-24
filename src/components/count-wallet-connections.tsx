import { useEffect, useRef } from 'react'
import { useAccount } from 'wagmi'
import { track } from 'utils/analytics'

/*
 * Counts wallet connections for analytics, never whose they are. A wallet
 * that comes back by itself as the page loads says so, so that the people
 * who pressed Connect can be told apart. Switching account counts nothing.
 */
const CountWalletConnections = () => {
  const { status } = useAccount()
  // wagmi calls both "connecting" where the browser keeps no record of the
  // wallet: it came back by itself if the page was never without one.
  const byItself = useRef(true)

  useEffect(() => {
    if (status === 'connected')
      track('wallet_connected', { reconnected: byItself.current })
    if (status !== 'connecting') byItself.current = status === 'reconnecting'
  }, [status])

  return null
}

export default CountWalletConnections
