import React, { useMemo } from 'react'
import styled from 'styled-components'
import { useLocation, useParams, useSearchParams } from 'react-router-dom'
import { CurateIcon } from 'components/curate/icons'
import { RowTag } from 'components/curate/entry-line'
import { SkeletonBlock } from 'components/curate/primitives'
import { Modal } from 'components/ui'
import useUrlChainId from 'hooks/use-url-chain-id'
import { usePolicyHistory } from 'hooks/use-policy-history'
import {
  PolicyHistoryEntry,
  type PolicyListKind,
} from 'utils/fetch-policy-history'
import { parseIpfs, storedFileUrl } from 'utils/ipfs-parse'
import UnverifiedLink from 'components/unverified-link'
import { formatPolicyDate } from 'utils/format-updated-ago'
import { getTxPage } from 'utils/network-utils'

const HistoryList = styled.ul`
  margin: 0;
  padding: 0;
  /* Capped, so the dialog keeps clear of the viewport's edges on a list
     with a long history. */
  max-height: 65vh;
  overflow-y: auto;
  list-style: none;
  scrollbar-width: thin;
`

const HistoryItem = styled.li`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px 16px;
  min-height: 52px;
  padding: 8px 0;

  & + & {
    border-top: 1px solid var(--glass-border);
  }
`

const When = styled.span`
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  flex: 1 1 240px;
  gap: 4px 10px;
  color: var(--color-text);
  font-size: 14px;
  line-height: 20px;
  font-variant-numeric: tabular-nums;
`

const Actions = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 18px;
  font-size: 14px;
  line-height: 20px;

  a,
  button {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 6px 0;
    border: 0;
    background: none;
    color: var(--color-primary);
    font: inherit;
    font-weight: 500;
    text-decoration: none;
    cursor: pointer;
  }

  a {
    color: var(--color-muted);
    font-weight: 400;
  }

  a:hover {
    color: var(--color-text);
  }

  button:hover {
    text-decoration: underline;
  }

  :is(a, button):focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 2px;
    border-radius: 4px;
  }
`

const Said = styled.li`
  padding: 20px 0;
  color: var(--color-muted);
  font-size: 14px;
  line-height: 22px;
`

const SKELETON_KEYS = ['skeleton-0', 'skeleton-1', 'skeleton-2'] as const

interface PolicyHistoryModalProps {
  onClose: () => void
  /** The list's kind: the history waits until its page knows it. */
  policyKind?: PolicyListKind
}

const PolicyHistoryModal: React.FC<PolicyHistoryModalProps> = ({
  onClose,
  policyKind,
}) => {
  const { tcrAddress } = useParams<{ tcrAddress: string }>()
  const chainId = useUrlChainId()
  const [searchParams, setSearchParams] = useSearchParams()
  // Kept on each switch of policy, so Back still steps back to the page.
  const { state } = useLocation()

  const currentPolicyTx = searchParams.get('policyTx')
  const currentAttachmentUrl = searchParams.get('attachment')

  const {
    data: historyData,
    isLoading,
    isError,
  } = usePolicyHistory(tcrAddress, chainId ?? undefined, policyKind)

  const history = useMemo(() => {
    if (!historyData) return []
    return [...historyData].reverse()
  }, [historyData])

  const handleViewPolicy = (entry: PolicyHistoryEntry, url: string) => {
    setSearchParams(
      (prev) => {
        const newParams = new URLSearchParams(prev)
        newParams.set('attachment', url)
        newParams.set('policyTx', entry.txHash)
        newParams.set('isPolicy', 'true')
        return newParams
      },
      { replace: true, state },
    )
    onClose()
  }

  return (
    <Modal
      visible
      title="Policy versions"
      onCancel={onClose}
      footer={null}
      width={640}
      centered
    >
      <HistoryList>
        {isLoading &&
          history.length === 0 &&
          SKELETON_KEYS.map((key) => (
            <HistoryItem key={key} aria-hidden>
              <SkeletonBlock $height="14px" $width="min(320px, 80%)" />
            </HistoryItem>
          ))}
        {isError && history.length === 0 && (
          <Said>The versions did not load. Try again in a moment.</Said>
        )}
        {!isLoading && !isError && history.length === 0 && (
          <Said>No policy was found for this list.</Said>
        )}
        {history.map((entry) => {
          const { endDate } = entry
          const policyUrl = storedFileUrl(entry.policyURI)
          const isCurrent = endDate === null
          const isViewing = currentPolicyTx
            ? entry.txHash === currentPolicyTx
            : isCurrent && currentAttachmentUrl === parseIpfs(entry.policyURI)
          return (
            <HistoryItem key={entry.txHash}>
              <When>
                {isCurrent
                  ? `Since ${formatPolicyDate(entry.startDate)}`
                  : `${formatPolicyDate(entry.startDate)} to ${formatPolicyDate(endDate)}`}
                {isCurrent && <RowTag data-tone="primary">Current</RowTag>}
                {isViewing && <RowTag>On screen</RowTag>}
              </When>
              <Actions>
                {!policyUrl ? (
                  <UnverifiedLink value={entry.policyURI}>
                    Policy
                  </UnverifiedLink>
                ) : (
                  !isViewing && (
                    <button
                      type="button"
                      onClick={() => handleViewPolicy(entry, policyUrl)}
                    >
                      Read it
                    </button>
                  )
                )}
                {chainId && (
                  <a
                    href={getTxPage({
                      networkId: chainId,
                      txHash: entry.txHash,
                    })}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Transaction
                    <CurateIcon name="external" size={12} />
                  </a>
                )}
              </Actions>
            </HistoryItem>
          )
        })}
      </HistoryList>
    </Modal>
  )
}

export default PolicyHistoryModal
