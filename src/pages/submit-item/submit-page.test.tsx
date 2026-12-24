import React from 'react'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from 'test/render'
import { readContractFacts } from 'utils/contract-facts'
import { request } from 'utils/indexer-request'
import {
  SubmitPage,
  type SubmitPageProps,
  type SubmitTerms,
} from './submit-page'
import { buildInitialValues } from './form'
import { draftKey, saveDraft } from './draft'

vi.mock('@reown/appkit/react', () => ({
  useAppKitState: () => ({ open: false }),
}))
vi.mock('utils/indexer-request', () => ({ request: vi.fn() }))
vi.mock('utils/contract-facts', async (load) => ({
  ...(await load<typeof import('utils/contract-facts')>()),
  readContractFacts: vi.fn(),
}))
vi.mock('@kleros/kleros-app', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kleros/kleros-app')>()),
  useAtlasProvider: () => ({ roleRestrictions: undefined }),
}))

const LIST = '/tcr/100/0x66260c69d03837016d88c9877e61e08ef74c59f2'
const OTHER_CHAIN = '/tcr/1/0x66260c69d03837016d88c9877e61e08ef74c59f2'

const COLUMNS = [
  { label: 'Name', type: 'text', isIdentifier: true },
  { label: 'Website', type: 'link' },
] as Column[]
const BLANK: unknown[] = []
const ENTRY: unknown[] = ['Rejected entry', 'https://old.example']

const TERMS: SubmitTerms = {
  parts: [],
  amountText: '1 xDAI',
  outcomes: [],
}

const props = (overrides: Partial<SubmitPageProps> = {}): SubmitPageProps => ({
  registryPath: LIST,
  registryTitle: 'Address Tags',
  itemName: 'tag',
  chainId: 100,
  lede: (policy) => <>If your tag follows the {policy}, it is accepted.</>,
  columns: COLUMNS,
  initialValues: BLANK,
  terms: TERMS,
  ready: true,
  gate: {},
  phase: 'idle',
  submitting: false,
  factoryChecks: {
    deployedWithStandardFactory: async () => true,
    deployedWithPermanentFactory: async () => true,
  },
  onSubmit: async () => {},
  ...overrides,
})

const open = (overrides?: Partial<SubmitPageProps>) =>
  renderWithProviders(<SubmitPage {...props(overrides)} />, {
    route: `${LIST}/submit`,
  })

const field = (name: string) => screen.getByRole('textbox', { name })
const restoredNote = () => screen.queryByText(/^Restored the tag you started/)

/** Opens the page, types into it, and leaves it. */
const typeAndLeave = async (
  values: Record<string, string>,
  overrides?: Partial<SubmitPageProps>,
) => {
  const user = userEvent.setup()
  const { unmount } = open(overrides)
  for (const [name, value] of Object.entries(values)) {
    await user.clear(field(name))
    await user.type(field(name), value)
  }
  unmount()
}

/*
 * The submit form keeps a draft for its tab (draft.ts): leaving the page by
 * any route, or reloading it, never loses what was typed. Each render below
 * is the page opening; unmounting it is the page being left.
 */
describe('Submit page: the draft', () => {
  it('opens with what was typed after the page was left, and says so', async () => {
    await typeAndLeave({ Name: 'Kleros' })
    open()

    expect(field('Name')).toHaveValue('Kleros')
    expect(restoredNote()).toHaveTextContent(
      'Restored the tag you started. Clear form',
    )
  })

  it('never shows a draft on another chain or list', async () => {
    await typeAndLeave({ Name: 'Kleros' })
    open({ registryPath: OTHER_CHAIN })

    expect(field('Name')).toHaveValue('')
    expect(restoredNote()).not.toBeInTheDocument()
  })

  it('never puts another draft in place of a resubmission’s values', async () => {
    await typeAndLeave({ Name: 'A new tag' })
    const { unmount } = open({ initialValues: ENTRY })

    expect(field('Name')).toHaveValue('Rejected entry')
    expect(restoredNote()).not.toBeInTheDocument()
    unmount()

    // The resubmission keeps a draft of its own, and the new one stays.
    await typeAndLeave({ Name: 'Fixed entry' }, { initialValues: ENTRY })
    const resubmission = open({ initialValues: ENTRY })
    expect(field('Name')).toHaveValue('Fixed entry')
    resubmission.unmount()
    open()
    expect(field('Name')).toHaveValue('A new tag')
  })

  it('starts again from the page’s own values with Clear form', async () => {
    const user = userEvent.setup()
    await typeAndLeave({ Name: 'Kleros' })
    const { unmount } = open()

    await user.click(screen.getByRole('button', { name: 'Clear form' }))
    expect(field('Name')).toHaveValue('')
    expect(field('Name')).toHaveFocus()
    expect(restoredNote()).not.toBeInTheDocument()
    unmount()

    open()
    expect(field('Name')).toHaveValue('')
  })

  it('goes once the entry is sent', async () => {
    const user = userEvent.setup()
    let leave = () => {}
    // What both submit hooks do once the transaction is confirmed: open the
    // new entry, which leaves this page, then reset the form.
    const onSubmit = vi.fn<SubmitPageProps['onSubmit']>(
      async (_values, _columns, resetForm) => {
        leave()
        resetForm({})
      },
    )
    const { unmount } = open({ onSubmit })
    leave = unmount
    await user.type(field('Name'), 'Kleros')
    await user.type(field('Website'), 'https://kleros.io')
    // Left first: user-event drops a click whose press also blurs a field.
    await user.tab()
    await user.click(
      screen.getAllByRole('button', { name: 'Submit a tag · 1 xDAI' })[0],
    )
    await waitFor(() => expect(onSubmit).toHaveBeenCalled())

    open()
    expect(field('Name')).toHaveValue('')
    expect(restoredNote()).not.toBeInTheDocument()
  })

  it('is let go while the transaction mines, and back if it fails', async () => {
    const user = userEvent.setup()
    const { rerender } = open()
    await user.type(field('Name'), 'Kleros')
    expect(window.sessionStorage).toHaveLength(1)

    rerender(<SubmitPage {...props({ phase: 'mining', submitting: true })} />)
    expect(window.sessionStorage).toHaveLength(0)

    rerender(<SubmitPage {...props()} />)
    expect(window.sessionStorage).toHaveLength(1)
  })

  it('goes with Cancel, once leaving is confirmed', async () => {
    const user = userEvent.setup()
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    open()
    await user.type(field('Name'), 'Kleros')
    const cancel = screen.getAllByRole('link', { name: 'Cancel' })[0]

    await user.click(cancel)
    expect(confirm).toHaveBeenCalledWith(
      'Leave this page? What you entered will be lost.',
    )
    expect(window.sessionStorage).toHaveLength(1)

    confirm.mockReturnValue(true)
    await user.click(cancel)
    expect(window.sessionStorage).toHaveLength(0)
  })

  it('still asks before the tab is left while anything is entered', async () => {
    await typeAndLeave({ Name: 'Kleros' })
    open()

    // Nothing typed since it opened: the restored text is still unsent.
    const event = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
  })

  it('asks for a picked file again: files are not kept', () => {
    const columns = [
      { label: 'Name', type: 'text', isIdentifier: true },
      { label: 'Logo', type: 'image' },
    ] as Column[]
    const start = buildInitialValues(columns, BLANK)
    saveDraft(draftKey(LIST, start), columns, start, {
      Name: 'Kleros',
      Logo: new File(['png'], 'logo.png', { type: 'image/png' }),
    })
    open({ columns })

    expect(field('Name')).toHaveValue('Kleros')
    expect(restoredNote()).toHaveTextContent(
      'Restored the tag you started; choose its files again.',
    )
  })

  it('never breaks the form when storage is blocked or full', async () => {
    const user = userEvent.setup()
    const refuse = () => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError')
    }
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(refuse)
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(refuse)
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(refuse)
    open()

    await user.type(field('Name'), 'Kleros')
    expect(field('Name')).toHaveValue('Kleros')
    fireEvent.blur(field('Name'))
    expect(restoredNote()).not.toBeInTheDocument()
  })
})

/* What stands between a visitor and a deposit they would lose. */
describe('Submit page: before the deposit', () => {
  const button = () =>
    screen.getAllByRole('button', { name: 'Submit a tag · 1 xDAI' })[0]

  it('puts the policy in the first sentence', () => {
    open({
      policyURI:
        '/ipfs/QmarLK8MmtshY7tRPqh7TXFLLqFprAhE4KqDXHkP1ppydN/policy.pdf',
    })
    const [first] = screen.getAllByRole('link', { name: 'listing policy' })
    expect(first.closest('p')).toHaveTextContent(
      'If your tag follows the listing policy, it is accepted.',
    )
    expect(first).toHaveAttribute('target', '_blank')
  })

  it('names the list it submits to', () => {
    open()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Submit a tag to Address Tags',
    )
    expect(
      screen.getByRole('link', { name: 'Back to the list' }),
    ).toHaveAttribute('href', LIST)
  })

  it('goes to the first field that is missing, and sends nothing', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn<SubmitPageProps['onSubmit']>(async () => {})
    open({ onSubmit })
    await user.type(field('Name'), 'Kleros')
    await user.click(button())

    await waitFor(() => expect(field('Website')).toHaveFocus())
    expect(field('Website')).toHaveAccessibleDescription('Required.')
    expect(field('Name')).not.toHaveAttribute('aria-invalid')
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('sends nothing while the wallet still blocks it, Enter included', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn<SubmitPageProps['onSubmit']>(async () => {})
    open({
      onSubmit,
      initialValues: ENTRY,
      gate: { blocker: 'Checking your xDAI balance…' },
    })
    expect(button()).toBeDisabled()
    await user.type(field('Name'), '{Enter}')
    expect(onSubmit).not.toHaveBeenCalled()
  })
})

/* The address's own answers, while the entry can still be put right. */
describe('Submit page: one press, one entry', () => {
  const LISTS = [
    { label: 'Address', type: 'GTCR address', isIdentifier: true },
  ] as Column[]
  const slowChecks = {
    deployedWithStandardFactory: () =>
      new Promise<boolean>((resolve) => setTimeout(() => resolve(true), 60)),
    deployedWithPermanentFactory: async () => true,
  }
  const listPage = (overrides: Partial<SubmitPageProps>) =>
    props({
      columns: LISTS,
      initialValues: ['0x66260c69d03837016d88c9877e61e08ef74c59f2'],
      factoryChecks: slowChecks,
      ...overrides,
    })
  const press = () =>
    fireEvent.click(screen.getAllByRole('button', { name: /^Submit a tag/ })[0])

  it('sends once when pressed again while the form is being checked', async () => {
    const onSubmit = vi.fn(async () => {})
    renderWithProviders(<SubmitPage {...listPage({ onSubmit })} />)
    press()
    await new Promise((resolve) => setTimeout(resolve, 20))
    press()
    await waitFor(() => expect(onSubmit).toHaveBeenCalled())
    await new Promise((resolve) => setTimeout(resolve, 150))
    expect(onSubmit).toHaveBeenCalledTimes(1)
  })

  it('sends nothing when the wallet starts blocking it meanwhile', async () => {
    const onSubmit = vi.fn(async () => {})
    const { rerender } = renderWithProviders(
      <SubmitPage {...listPage({ onSubmit })} />,
    )
    press()
    rerender(
      <SubmitPage
        {...listPage({ onSubmit, gate: { blocker: 'Not enough xDAI' } })}
      />,
    )
    await new Promise((resolve) => setTimeout(resolve, 200))
    expect(onSubmit).not.toHaveBeenCalled()
  })
})

describe('Submit page: what the contract says', () => {
  const ADDRESS = '0x66260C69d03837016d88c9877e61e08Ef74C59F2'
  const TOKEN = [
    { label: 'Address', type: 'rich address', isIdentifier: true },
    { label: 'Name', type: 'text', isIdentifier: true },
    { label: 'Symbol', type: 'text' },
    { label: 'Decimals', type: 'number' },
  ] as Column[]
  const DAI = { isContract: true, name: 'Dai', symbol: 'DAI', decimals: 18 }

  beforeEach(() => {
    vi.mocked(readContractFacts).mockReset().mockResolvedValue(DAI)
    vi.mocked(request).mockResolvedValue({ duplicates: [] })
  })

  it('offers a token’s answers, and fills only what is empty', async () => {
    const user = userEvent.setup()
    open({ columns: TOKEN })
    await user.type(field('Name'), 'Dai Stablecoin')
    await user.type(field('Address'), ADDRESS)
    expect(
      await screen.findByText(/^Found on Ethereum: Dai \(DAI\), 18 decimals/),
    ).toBeVisible()
    expect(field('Symbol')).toHaveValue('')

    await user.click(screen.getByRole('button', { name: 'Fill these in' }))
    expect(field('Symbol')).toHaveValue('DAI')
    expect(field('Decimals')).toHaveValue('18')
    expect(field('Name')).toHaveValue('Dai Stablecoin')
    expect(
      screen.queryByRole('button', { name: 'Fill these in' }),
    ).not.toBeInTheDocument()

    // The name may be right to differ: it is said, and left as it is.
    expect(screen.getByText(/^The contract says “Dai”\./)).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Use it' }))
    expect(field('Name')).toHaveValue('Dai')
    expect(screen.queryByText(/^The contract says/)).not.toBeInTheDocument()
  })

  it('takes the network and the address from an explorer’s link', async () => {
    const user = userEvent.setup()
    open({ columns: TOKEN })
    await user.click(field('Address'))
    await user.paste(`https://basescan.org/token/${ADDRESS}`)
    expect(field('Address')).toHaveValue(ADDRESS)
    expect(await screen.findByText(/^Found on Base:/)).toBeVisible()
    expect(readContractFacts).toHaveBeenCalledWith(8453, ADDRESS)
  })

  it('asks about the network when nothing is at the address', async () => {
    vi.mocked(readContractFacts).mockResolvedValue({ isContract: false })
    const user = userEvent.setup()
    open({ columns: TOKEN })
    await user.type(field('Address'), ADDRESS)
    expect(
      await screen.findByText(
        'No contract at this address on Ethereum. Is it the right network?',
      ),
    ).toBeVisible()
    expect(
      screen.queryByRole('button', { name: 'Fill these in' }),
    ).not.toBeInTheDocument()
  })

  it('says so when a token’s contract does not answer like one', async () => {
    vi.mocked(readContractFacts).mockResolvedValue({ isContract: true })
    const user = userEvent.setup()
    open({ columns: TOKEN })
    await user.type(field('Address'), ADDRESS)
    expect(
      await screen.findByText(
        'The contract gives no name, symbol and decimals',
      ),
    ).toBeVisible()
  })

  it('never passes off a read that failed as a check', async () => {
    vi.mocked(readContractFacts).mockRejectedValueOnce(new Error('down'))
    const user = userEvent.setup()
    open({ columns: TOKEN })
    await user.type(field('Address'), ADDRESS)
    expect(
      await screen.findByText(/^Ethereum did not answer/),
    ).toHaveTextContent('so this address is not checked')
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText(/^Found on Ethereum/)).toBeVisible()
  })

  it('names the chain a chain id stands for', async () => {
    const user = userEvent.setup()
    open({
      columns: [{ label: 'EVM Chain ID', type: 'number' }] as Column[],
    })
    await user.type(field('EVM Chain ID'), '43114')
    expect(screen.getByText('Avalanche C-Chain')).toBeVisible()
  })
})
