import React, { useState } from 'react'
import styled from 'styled-components'
import {
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom'
import { CurateIcon } from 'components/curate/icons'
import { Button, ButtonAnchor } from 'components/curate/primitives'
import { isOpenedHere } from 'hooks/use-attachment'
import type { PolicyListKind } from 'utils/fetch-policy-history'
import PolicyHistoryModal from './policy-history-modal'

const Bar = styled.header`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;

  @media (max-width: 560px) {
    gap: 12px 4px;
  }
`

const Title = styled.h1`
  flex: 1 1 auto;
  margin: 0;
  color: var(--color-text);
  font-size: 22px;
  line-height: 28px;

  @media (max-width: 560px) {
    order: 1;
    flex-basis: 100%;
  }
`

const Actions = styled.div`
  display: flex;
  align-items: center;
  gap: 4px;

  @media (max-width: 560px) {
    margin-left: auto;
  }
`

/* A phone keeps the way back and both actions on one line. */
const FileLink = styled(ButtonAnchor)`
  @media (max-width: 560px) {
    width: 36px;
    padding: 0;

    > span {
      display: none;
    }
  }
`

const BackArrow = styled(CurateIcon)`
  transform: rotate(180deg);
`

const Header: React.FC<{
  policyKind?: PolicyListKind
  /** The file's own address, when it is one the viewer can open. */
  fileUrl?: string
}> = ({ policyKind, fileUrl }) => {
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const { state } = useLocation()
  const { itemID } = useParams<{ itemID?: string }>()
  const [isHistoryOpen, setIsHistoryOpen] = useState(false)

  const isPolicy = searchParams.has('isPolicy') || searchParams.has('policyTx')
  const openedHere = isOpenedHere(state)

  const handleReturn = () => {
    // Opened from the page under it: step back to that page, as the
    // browser's Back does, so the viewer leaves no entry behind. A viewer
    // reached by a link has no such entry: its page is the same address
    // without the viewer's parameters.
    if (openedHere) {
      navigate(-1)
      return
    }
    setSearchParams(
      (prev) => {
        const newParams = new URLSearchParams(prev)
        newParams.delete('attachment')
        newParams.delete('policyTx')
        newParams.delete('isPolicy')
        return newParams
      },
      { replace: true },
    )
  }

  return (
    <>
      <Bar>
        <Button
          type="button"
          $variant="secondary"
          $size="sm"
          onClick={handleReturn}
        >
          <BackArrow name="arrow" size={14} />
          {/* A policy opens in a tab of its own from most places: there is
              nothing to go back to, but there is a page to go to. */}
          {openedHere ? 'Back' : itemID ? 'Go to the entry' : 'Go to the list'}
        </Button>
        <Title>{isPolicy ? 'Listing policy' : 'Attached file'}</Title>
        <Actions>
          {isPolicy && (
            <Button
              type="button"
              $variant="ghost"
              $size="sm"
              onClick={() => setIsHistoryOpen(true)}
            >
              Past versions
            </Button>
          )}
          {fileUrl && (
            <FileLink
              $variant="ghost"
              $size="sm"
              href={fileUrl}
              rel="noreferrer"
              target="_blank"
              aria-label="Open the file"
              title="Open the file in a new tab"
            >
              <span>Open the file</span>
              <CurateIcon name="external" size={14} />
            </FileLink>
          )}
        </Actions>
      </Bar>
      {isHistoryOpen && (
        <PolicyHistoryModal
          policyKind={policyKind}
          onClose={() => setIsHistoryOpen(false)}
        />
      )}
    </>
  )
}

export default Header
