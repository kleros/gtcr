import React from 'react'
import ReactBlockies from 'react-blockies'
import styled from 'styled-components'

/*
 * The picture an address draws of itself (a blockie): the same address always
 * looks the same, on this site and on the explorers, so a curator met twice
 * is recognised before the address is read. Decoration beside the address,
 * never instead of it.
 */
const Frame = styled.span`
  position: relative;
  display: inline-flex;
  flex: 0 0 auto;
  overflow: hidden;
  border-radius: var(--radius-pill);

  &::after {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: inherit;
    box-shadow: inset 0 0 0 1px var(--glass-border);
  }

  canvas {
    display: block;
    width: 100% !important;
    height: 100% !important;
  }
`

const AddressPicture = ({
  address,
  size = 32,
  className,
}: {
  address: string
  /** Its side in px. */
  size?: number
  className?: string
}) => (
  <Frame
    aria-hidden
    className={className}
    style={{ width: size, height: size }}
  >
    <ReactBlockies
      seed={address.toLowerCase()}
      size={8}
      scale={Math.ceil((size * 2) / 8)}
    />
  </Frame>
)

export default AddressPicture
