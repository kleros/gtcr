import React from 'react'
import styled from 'styled-components'
import { Tag } from './primitives'

/*
 * The mark of a Stake list (PermanentGTCR), the one kind that differs from
 * the default. A standard list carries no kind label at all: the tag is the
 * exception, its absence is neutral (the same rule as the Kleros Verified
 * seal). Indigo is the kind's own colour, mixed toward the theme's text so
 * the word reads at 4.5:1 or more on its fill in every theme.
 */

const STAKE_TAG_TITLE =
  'Stake list: an entry’s stake stays locked while it is listed, and a successful challenge takes it.'

const Indigo = styled(Tag)`
  flex: none;
  background: var(--color-indigo-soft);
  color: color-mix(in srgb, var(--color-indigo) 78%, var(--color-text));
`

export const StakeTag = () => <Indigo title={STAKE_TAG_TITLE}>Stake</Indigo>

/** The tag for a Stake list, nothing for a standard one. */
export const KindTag = ({ kind }: { kind: 'standard' | 'permanent' }) =>
  kind === 'permanent' ? <StakeTag /> : null
