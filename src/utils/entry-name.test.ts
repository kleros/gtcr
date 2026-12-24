import { describe, expect, it } from 'vitest'
import { describeEntry, nameEntry, type EntryProp } from './entry-name'

const field = (
  label: string,
  value: string,
  type = 'text',
  identifier = true,
): EntryProp => ({ label, value, type, identifier })

const ADDRESS = '0x99A05c4d1f9e0fa2c7bbc9c1c1e0d4a4a26386fC'
const RICH = `eip155:8453:${ADDRESS}`
const nameOf = (...props: EntryProp[]) => nameEntry(props).entry?.text

describe('nameEntry', () => {
  it('leads with the name, then the symbol, whatever the columns’ order', () => {
    expect(
      nameOf(
        field('Address', RICH, 'rich address'),
        field('Symbol', 'USDC'),
        field('Name', 'USD Coin'),
      ),
    ).toBe('USD Coin · USDC')
    expect(
      nameOf(
        field('Project Name', 'Uniswap'),
        field('Public Name Tag', 'Universal Router V2.1.2'),
      ),
    ).toBe('Uniswap · Universal Router V2.1.2')
  })

  it('passes over the columns that only describe, when one names', () => {
    expect(
      nameOf(
        field('Blockchain', 'Ethereum'),
        field('dApp Name', 'DeFi Franc'),
        field('Domain name', 'app.defifranc.com'),
      ),
    ).toBe('DeFi Franc · app.defifranc.com')
    // Nothing is called a name here: what the list has still names it.
    expect(nameOf(field('Follower', 'biden'))).toBe('biden')
  })

  it('says the same thing once, and never a dash', () => {
    expect(nameOf(field('Name', 'Reef'), field('Symbol', 'REEF'))).toBe('Reef')
    expect(nameOf(field('Name', 'sdf'), field('Name Tag', '-'))).toBe('sdf')
    expect(nameOf(field('Address', '-'))).toBeUndefined()
  })

  it('names a repository by its link rather than a commit hash', () => {
    expect(
      nameOf(
        field('Commit hash', 'f8da03dd7fd7fb1158c79a5d48b43f9846b98984'),
        field('EVM Chain ID', '100', 'number'),
        field(
          'Github Repository URL',
          'https://github.com/kleros/atq-module.git',
          'link',
        ),
      ),
    ).toBe('kleros/atq-module')
    expect(nameOf(field('Name', 'https://www.iosiro.com'))).toBe('iosiro.com')
  })

  it('shows a key or an address short, whole in value', () => {
    const key = `0x${'a1'.repeat(48)}`
    expect(nameEntry([field('Key', key)]).entry).toEqual({
      text: '0xa1a1…a1a1',
      address: true,
      value: key,
    })
    expect(
      nameEntry([field('Address', RICH, 'rich address')]).entry,
    ).toMatchObject({
      text: '0x99A0…86fC',
      value: ADDRESS,
      network: 'Base',
      chainId: 8453,
    })
  })
})

describe('describeEntry', () => {
  it('adds the address behind a name, and the entry’s own logo', () => {
    const line = describeEntry([
      field('Address', RICH, 'rich address'),
      field('Logo', '/ipfs/Qm/logo.png', 'image', false),
      field('Name', 'USD Coin'),
    ])
    expect(line?.address).toEqual({
      text: '0x99A0…86fC',
      value: ADDRESS,
      network: 'Base',
      networkId: 'eip155:8453',
    })
    expect(line?.picture).toBe('/ipfs/Qm/logo.png')
    expect(line?.fields).toContain('Name: USD Coin')
  })

  it('takes no proof for a logo, and repeats no address', () => {
    const line = describeEntry([
      field('Contract address', RICH, 'rich address'),
      field('Visual proof', '/ipfs/Qm/shot.png', 'image', false),
    ])
    expect(line?.picture).toBeUndefined()
    expect(line?.address).toBeUndefined()
    expect(line?.name?.address).toBe(true)
  })

  it('says nothing of an entry with no readable field', () => {
    expect(describeEntry([])).toBeUndefined()
  })
})
