import { createContext, useContext, useMemo } from 'react'
import { useLocation } from 'react-router-dom'

const PageChain = createContext<number | null>(null)

/**
 * The chain of what a page shows, where its address does not name one: the
 * review page (/review) shows entries of lists on any chain, and what reads
 * useUrlChainId inside it (addresses, explorers, coins) has to follow the
 * entry on screen.
 */
export const PageChainProvider = PageChain.Provider

/**
 * Extract the chain ID from the current URL path.
 * Matches /tcr/:chainId/..., /factory/:chainId, /factory-permanent/:chainId
 * and /launch/:chainId; inside a PageChainProvider, the chain it names.
 * @returns {number|null} The chain ID from the URL, or null if not found.
 */
const useUrlChainId = () => {
  const page = useContext(PageChain)
  const location = useLocation()
  return useMemo(() => {
    if (page) return page
    const match = location.pathname.match(
      /^\/(?:tcr|factory(?:-permanent)?|launch)\/(\d+)/,
    )
    return match ? Number(match[1]) : null
  }, [page, location.pathname])
}

export default useUrlChainId
