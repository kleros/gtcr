import { GNOSIS_LIST, STAKE_LIST } from './routes'
import { expect, test } from './support/test'

/* A list's page: its header, filters, sort, layout, pages and entries. */

const entries = (page: import('@playwright/test').Page) =>
  page.getByRole('region', { name: 'Tags', exact: true })

test.describe('Standard list', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(GNOSIS_LIST)
    await expect(
      page.getByRole('heading', { level: 1, name: 'Address Tags' }),
    ).toBeVisible()
  })

  test('the header names the list, its standing and what submitting costs', async ({
    page,
  }) => {
    const header = page.getByRole('region', { name: 'Address Tags' })
    await expect(header.getByText('Kleros Verified')).toBeVisible()
    await expect(
      header.getByRole('button', { name: /^Submit tag · [\d.]+ xDAI$/ }),
    ).toBeVisible()
    await expect(header).toContainText('A deposit, not a fee')
  })

  test('submitting opens the submit page', async ({ page }) => {
    await page.getByRole('button', { name: /^Submit tag/ }).click()
    await expect(page).toHaveURL(new RegExp(`${GNOSIS_LIST}/submit$`))
    await expect(page.getByRole('heading', { level: 1 })).toContainText(
      'Submit a tag to',
    )
  })

  test('a tab filters the entries and keeps it in the address', async ({
    page,
  }) => {
    const tab = page
      .getByRole('navigation', { name: 'Status' })
      .getByRole('link', { name: /^Registered [\d,]+$/ })
    await tab.click()
    await expect(tab).toHaveAttribute('aria-current', 'true')
    await expect(page).toHaveURL(/registered=true/)
    // A table on desktop, rows on a phone: either way the first entry.
    await expect(
      entries(page)
        .getByRole('link', { name: /^Open tag: / })
        .first(),
    ).toBeVisible()
    await expect(entries(page)).toContainText('Registered')
    await expect(entries(page)).not.toContainText('Submitted')
  })

  test('the toolbar holds every control whole', async ({ page, isMobile }) => {
    const toolbar = page.getByRole('region', { name: 'Filters' })
    // Address Tags' entries are rich addresses: it has the Network menu.
    const network = toolbar.getByRole('combobox', { name: /^Network:/ })
    await expect(network).toBeVisible()
    const controls = [
      toolbar.getByRole('searchbox'),
      network,
      ...(isMobile
        ? [
            toolbar.getByRole('combobox', { name: /^Order:/ }),
            toolbar.getByRole('button', { name: 'Display' }),
          ]
        : [
            toolbar.getByRole('button', { name: 'Export CSV' }),
            toolbar.getByRole('switch', { name: 'Hide sensitive content' }),
            toolbar.getByRole('radiogroup', { name: 'Order' }),
            toolbar.getByRole('radiogroup', { name: 'Layout' }),
          ]),
    ]
    const bar = (await toolbar.boundingBox())!
    const boxes = await Promise.all(
      controls.map(async (control) => (await control.boundingBox())!),
    )
    // None past the toolbar's edges, none over another.
    for (const [i, a] of boxes.entries()) {
      expect(a.x).toBeGreaterThanOrEqual(bar.x - 0.5)
      expect(a.x + a.width).toBeLessThanOrEqual(bar.x + bar.width + 0.5)
      for (const b of boxes.slice(i + 1))
        expect(
          a.x + a.width <= b.x + 0.5 ||
            b.x + b.width <= a.x + 0.5 ||
            a.y + a.height <= b.y + 0.5 ||
            b.y + b.height <= a.y + 0.5,
        ).toBe(true)
    }
  })

  test('the search says how many it found, and clears', async ({ page }) => {
    const toolbar = page.getByRole('region', { name: 'Filters' })
    await toolbar.getByRole('searchbox').fill('uniswap')
    await expect(page).toHaveURL(/q=uniswap/)
    await expect(toolbar.getByRole('status').first()).toHaveText(
      /^\d[\d,]*\+?( of [\d,]+)? found$/,
    )
    await toolbar.getByRole('button', { name: 'Clear the search' }).click()
    await expect(page).not.toHaveURL(/q=/)
  })

  test('order and layout change the view', async ({ page, isMobile }) => {
    if (isMobile) {
      await page.getByRole('combobox', { name: /^Order:/ }).click()
      await page.getByRole('option', { name: 'Oldest' }).click()
    } else
      await page
        .getByRole('radiogroup', { name: 'Order' })
        .getByRole('radio', { name: 'Oldest' })
        .click()
    await expect(page).toHaveURL(/oldestFirst=true/)

    if (isMobile) await page.getByRole('button', { name: 'Display' }).click()
    await page
      .getByRole('radiogroup', { name: 'Layout' })
      .getByRole('radio', { name: 'Cards' })
      .click()
    await expect(entries(page).getByRole('table')).toHaveCount(0)
    await expect(entries(page).getByRole('link').first()).toBeVisible()
  })

  test('the sensitive-content switch flips', async ({ page, isMobile }) => {
    if (isMobile) await page.getByRole('button', { name: 'Display' }).click()
    const toggle = page.getByRole('switch', { name: /^Hide sensitive content/ })
    await expect(toggle).not.toBeChecked()
    await toggle.click()
    await expect(toggle).toBeChecked()
  })

  test('the next page shows other entries', async ({ page }) => {
    const pager = page.getByRole('navigation', { name: 'Pagination' })
    await expect(
      pager.getByRole('button', { name: 'Previous page' }),
    ).toBeDisabled()
    // The first entry's name, as a table row or as a card.
    const first = entries(page)
      .getByRole('link', { name: /^Open tag: / })
      .first()
    const before = await first.getAttribute('aria-label')
    await pager.getByRole('button', { name: 'Next page' }).click()
    await expect(first).not.toHaveAttribute('aria-label', before ?? '')
    await expect(
      pager.getByRole('button', { name: 'Previous page' }),
    ).toBeEnabled()
  })

  test('an entry opens its page, and the breadcrumb leads back', async ({
    page,
  }) => {
    const open = entries(page)
      .getByRole('link', { name: /^Open tag: / })
      .first()
    const label = (await open.getAttribute('aria-label')) ?? ''
    await open.click()
    await expect(page).toHaveURL(new RegExp(`${GNOSIS_LIST}/0x[0-9a-f]{64}$`))
    // The row names a tag "Project · Tag"; the page's title is the tag.
    const title = page.getByRole('heading', { level: 1 })
    await expect(title).toHaveText(/\S/)
    expect(label).toContain((await title.textContent())?.trim())
    await page
      .getByRole('navigation', { name: 'Breadcrumb' })
      .getByRole('link', { name: /^Address Tags/ })
      .click()
    await expect(page).toHaveURL(new RegExp(`${GNOSIS_LIST}$`))
  })

  test('the parameters name the governor and the arbitrator', async ({
    page,
  }) => {
    await page.getByRole('button', { name: 'Parameters' }).click()
    await expect(page.getByText('Governor', { exact: true })).toBeVisible()
    await expect(page.getByText('Arbitrator', { exact: true })).toBeVisible()
  })
})

test.describe('Stake list', () => {
  test('says what is locked and counts listed entries', async ({ page }) => {
    await page.goto(STAKE_LIST)
    const header = page.getByRole('region', { name: 'Telegram Chads' })
    await expect(header).toContainText('Locked, not spent')
    await expect(header).toContainText(/Stake/)
    await expect(
      page
        .getByRole('navigation', { name: 'Status' })
        .getByRole('link', { name: /^Listed \d+$/ }),
    ).toBeVisible()
  })
})
