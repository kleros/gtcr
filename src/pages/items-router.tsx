import React, { useContext, useEffect, Suspense, lazy } from 'react'
import { StandardTCRViewProvider } from 'contexts/standard-tcr-view-context'
import { useParams, useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { STALE_TIME } from 'consts'
import { ListPageSkeleton } from 'components/curate/page-skeletons'
import ErrorPage from 'pages/error-page'
import ClassicRetired from 'pages/classic-retired'
import AttachmentDisplay from 'components/attachment-display'
import useTcrNetwork from 'hooks/use-tcr-network'
import useCheckStandardCurate from 'hooks/use-check-standard-curate'
import useUrlChainId from 'hooks/use-url-chain-id'
import { useAttachmentPlace } from 'hooks/use-attachment'
import { policyKindOf, usePolicyHistory } from 'hooks/use-policy-history'
import { StakeContext } from 'contexts/stake-context'
import { useGraphqlBatcher } from 'contexts/graphql-batcher'
import { getChainById } from 'config/chains'
import { STANDARD_ITEMS_QUERY } from 'utils/graphql'
import { getAllowedAttachmentUrl } from 'utils/url-validation'
import { firstStandardItemsVariables } from './standard-items/query'

const StandardItems = lazy(() => import('./standard-items/index'))
const PermanentItems = lazy(() => import('./permanent-items/index'))

const ItemsRouter = () => {
  const { tcrAddress } = useParams<{
    tcrAddress: string
  }>()
  const urlChainId = useUrlChainId()
  // The URL's chain when Curate runs on it. Any other gets its own page
  // (below) at once, and nothing is asked for it.
  const chainId = urlChainId && getChainById(urlChainId) ? urlChainId : null
  const [searchParams] = useSearchParams()
  // A file the viewer cannot show (no value, or not on the IPFS gateway)
  // leaves the list in view.
  const isAttachmentOpen = !!getAllowedAttachmentUrl(
    searchParams.get('attachment'),
  )
  useAttachmentPlace(isAttachmentOpen)
  const {
    isStandardCurate,
    isClassicCurate,
    isPermanentCurate,
    checking,
    error,
    retry,
    recheck,
  } = useCheckStandardCurate()
  // The wallet is asked once the list's chain is known (useTcrNetwork).
  useTcrNetwork(!checking)
  const setIsPermanent = useContext(StakeContext)?.setIsPermanent
  const queryClient = useQueryClient()
  const { graphqlBatcher } = useGraphqlBatcher()

  useEffect(() => {
    setIsPermanent?.(isPermanentCurate)
    return () => setIsPermanent?.(false)
  }, [isPermanentCurate, setIsPermanent])

  // Prefetch the latest policy timestamp so the "(updated X ago)" badge
  // is warm in cache by the time the banner renders.
  // Once the check names the kind: Standard and Stake mark their policy
  // differently (fetch-policy-history isPolicyLog).
  const policyKind = policyKindOf({
    checking,
    isStandardCurate,
    isPermanentCurate,
  })
  // Only a Standard page shows the badge: on Stake this read (a backward
  // log scan) would warm nothing.
  usePolicyHistory(
    tcrAddress,
    chainId ?? undefined,
    policyKind === 'standard' ? policyKind : undefined,
    'latest',
  )

  // The page's first read, started beside the check of what kind of list
  // this is, so its entries do not wait for it.
  useEffect(() => {
    if (!chainId || !tcrAddress) return
    const variables = firstStandardItemsVariables(
      window.location.search,
      tcrAddress.toLowerCase(),
    )
    queryClient.prefetchQuery({
      queryKey: ['standardItems', variables],
      queryFn: () =>
        graphqlBatcher.fetch({
          id: crypto.randomUUID(),
          document: STANDARD_ITEMS_QUERY,
          variables,
          chainId,
        }),
      staleTime: STALE_TIME,
    })
  }, [chainId, tcrAddress, queryClient, graphqlBatcher])

  if (!chainId)
    return (
      <ErrorPage
        code="404"
        title="Chain not supported"
        message="Curate runs on Ethereum, Gnosis and Sepolia."
      />
    )

  // The viewer shows in the list's place. What the list shows stays mounted
  // under it, hidden, so its search, filters and place are there on Return.
  const withViewer = (list: React.ReactNode) => (
    <>
      {isAttachmentOpen && <AttachmentDisplay policyKind={policyKind} />}
      <div hidden={isAttachmentOpen}>{list}</div>
    </>
  )

  if (checking) return withViewer(<ListPageSkeleton />)

  if (error)
    return withViewer(
      <ErrorPage
        code="Error"
        title="This list did not load"
        message="The indexer did not answer."
        onRetry={retry}
      />,
    )

  if (!tcrAddress)
    return withViewer(
      <ErrorPage
        code="Error"
        title="List not found"
        message="No Curate list answers at this address on this chain."
      />,
    )

  if (isStandardCurate)
    return withViewer(
      <Suspense fallback={<ListPageSkeleton />}>
        <StandardTCRViewProvider tcrAddress={tcrAddress}>
          <StandardItems />
        </StandardTCRViewProvider>
      </Suspense>,
    )
  if (isClassicCurate)
    return withViewer(
      <ClassicRetired chainId={chainId} tcrAddress={tcrAddress} />,
    )
  if (isPermanentCurate)
    return withViewer(
      <Suspense fallback={<ListPageSkeleton />}>
        <PermanentItems />
      </Suspense>,
    )

  return withViewer(
    <ErrorPage
      code="Error"
      title="List not found"
      message="No Curate list was found at this address on this chain. A list created in the last few minutes may not be indexed yet: check again in a minute."
      onRetry={recheck}
    />,
  )
}

export default ItemsRouter
