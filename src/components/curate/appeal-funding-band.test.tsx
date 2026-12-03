import React from 'react'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { BigNumber } from 'ethers'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from 'test/render'
import { PARTY, SUBGRAPH_RULING } from 'utils/status-constants'
import { formatEther } from 'components/curate/item-standard-format'
import { AppealFundingBand } from './appeal-funding-band'
import { fundingSides, type FundingRound } from './appeal-funding-sides'

const XDAI = BigNumber.from(10).pow(18)
const START = 1_800_000_000
const END = START + 200_000
const NOW = START + 1_000

const FEES = {
  requester: {
    required: XDAI.mul(1512).div(10),
    reward: XDAI.mul(504).div(10),
  },
  challenger: {
    required: XDAI.mul(1008).div(10),
    reward: XDAI.mul(1008).div(10),
  },
}

const FORMAT = {
  figure: (value: BigNumber) => formatEther(value),
  amount: (value: BigNumber) => `${formatEther(value)} xDAI`,
}

const band = (
  overrides: Partial<FundingRound> = {},
  requesterName = 'submitter',
  // The chain's clock, which decides what can be funded; the device's (NOW)
  // only counts down.
  chainTime = NOW,
) => {
  const onFund = vi.fn()
  const sides = fundingSides({
    round: {
      ruling: SUBGRAPH_RULING.REJECT,
      hasPaidRequester: false,
      hasPaidChallenger: false,
      amountPaidRequester: XDAI.mul(648).div(10).toString(),
      amountPaidChallenger: '0',
      appealPeriodStart: String(START),
      appealPeriodEnd: String(END),
      ...overrides,
    },
    requesterName,
    ...FEES,
    chainTime,
  })
  renderWithProviders(
    <AppealFundingBand
      sides={sides}
      format={FORMAT}
      now={NOW}
      onFund={onFund}
    />,
  )
  return { onFund }
}

describe('AppealFundingBand', () => {
  it('opens the funding dialog on exactly the side whose button was pressed', async () => {
    const { onFund } = band()
    await userEvent.click(
      screen.getByRole('button', { name: 'Fund the submitter' }),
    )
    expect(onFund).toHaveBeenLastCalledWith(PARTY.REQUESTER)
    await userEvent.click(
      screen.getByRole('button', { name: 'Fund the challenger' }),
    )
    expect(onFund).toHaveBeenLastCalledWith(PARTY.CHALLENGER)
    expect(onFund).toHaveBeenCalledTimes(2)
  })

  it('names each side, where the ruling leaves it, and what it has raised', () => {
    band()
    const region = screen.getByRole('region', { name: 'Appeal funding' })
    const submitter = within(region).getByRole('group', {
      name: /^Submitter: 42%/,
    })
    expect(submitter).toHaveTextContent('losing')
    expect(submitter).toHaveTextContent('64.8 of 151.2 xDAI raised')
    expect(submitter).toHaveTextContent('Backers can win up to 50.4 xDAI')
    const challenger = within(region).getByRole('group', {
      name: /^Challenger: 0%/,
    })
    expect(challenger).toHaveTextContent('winning')
    expect(challenger).toHaveTextContent('0 of 100.8 xDAI raised')
  })

  it('leaves a fully funded side without a button', () => {
    band({
      hasPaidRequester: true,
      amountPaidRequester: XDAI.mul(1512).div(10).toString(),
    })
    const submitter = screen.getByRole('group', { name: /^Submitter: 100%/ })
    expect(submitter).toHaveTextContent('Fully funded · 151.2 xDAI')
    expect(within(submitter).queryByRole('button')).toBeNull()
    expect(
      screen.getByRole('button', { name: 'Fund the challenger' }),
    ).toBeInTheDocument()
  })

  it('gives no side a role when jurors refused to rule, and names a removal requester', () => {
    band({ ruling: SUBGRAPH_RULING.NONE }, 'requester')
    expect(screen.queryByText('losing')).toBeNull()
    expect(screen.queryByText('winning')).toBeNull()
    expect(
      screen.getByRole('button', { name: 'Fund the requester' }),
    ).toBeInTheDocument()
  })

  it('offers a side by the chain clock, the countdown by the device clock', () => {
    // The device is past the losing side's half; the chain, a few seconds
    // behind it, is not, and the contract goes by the chain: the button
    // stays, with no countdown under it.
    const half = START + 500
    band({ appealPeriodEnd: String(START + 1_000) }, 'submitter', half - 5)
    const submitter = screen.getByRole('group', { name: /^Submitter/ })
    expect(submitter).not.toHaveTextContent('left')
    expect(submitter).not.toHaveTextContent('time is up')
    expect(
      within(submitter).getByRole('button', { name: 'Fund the submitter' }),
    ).toBeInTheDocument()
  })

  it('offers no button once a side is out of time', () => {
    // The losing side's half ended before now.
    band({ appealPeriodEnd: String(START + 1_500) })
    const submitter = screen.getByRole('group', { name: /^Submitter/ })
    expect(submitter).toHaveTextContent('time is up')
    expect(within(submitter).queryByRole('button')).toBeNull()
  })
})
