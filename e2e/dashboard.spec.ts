import { expect, test } from './support/test'

/* The dashboard: its title, its figures, the chart's range and its links. */

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('the title reads as one sentence to a screen reader', async ({ page }) => {
  await expect(page.getByRole('heading', { level: 1 })).toHaveAccessibleName(
    'Verify tokens, contracts, domains and more, or earn by keeping lists clean.',
  )
})

test('the money is in dollars, all of it at once', async ({ page }) => {
  const money = page.getByRole('region', { name: 'The money on Kleros Curate' })
  for (const label of ['Passed through Curate', 'Bounties won'])
    await expect(money).toContainText(label)
  await expect(money.getByText(/^\$[\d.]+[KM]?\+?$/).first()).toBeVisible()
  await expect(
    money.getByRole('link', { name: /review the entries open to challenge$/ }),
  ).toHaveAttribute('href', '/review')
})

test('the figures count entries, lists and requests', async ({ page }) => {
  const holds = page.getByRole('region', { name: 'What the lists hold' })
  for (const label of ['Entries', 'Lists', 'Open to challenge', 'In court'])
    await expect(holds).toContainText(label)
  await expect(
    page.getByRole('status').filter({ hasText: 'Live' }).first(),
  ).toBeVisible()
})

test('the search under the title opens the site’s search', async ({ page }) => {
  await page
    .getByRole('main')
    .getByRole('button', { name: /^Search tokens, addresses/ })
    .click()
  const field = page
    .getByRole('dialog')
    .getByRole('textbox', { name: 'Search tokens, addresses, domains, lists' })
  await expect(field).toBeFocused()
})

test('the chart switches range and says what it shows', async ({ page }) => {
  const range = page.getByRole('radiogroup', { name: 'Activity range' })
  const legend = page.getByRole('list', { name: 'Chart series' })
  await expect(range.getByRole('radio', { name: '6M' })).toBeChecked()
  await expect(legend).toContainText('Per week')

  await range.getByRole('radio', { name: '30D' }).click()
  await expect(range.getByRole('radio', { name: '30D' })).toBeChecked()
  await expect(legend).toContainText('Per day')

  await range.getByRole('radio', { name: '3Y' }).click()
  await expect(legend).toContainText('Per month')

  // Top curators follow the chart's range (round 8).
  await expect(
    page.getByRole('region', { name: 'Top curators' }),
  ).toContainText('Last 3 years')
})

test('a top curator opens their profile', async ({ page }) => {
  const curators = page.getByRole('region', { name: 'Top curators' })
  const first = curators.getByRole('link').first()
  const href = await first.getAttribute('href')
  expect(href).toMatch(/^\/address\/0x[0-9a-f]{40}$/)
  await first.click()
  await expect(page).toHaveURL(new RegExp(`${href}$`))
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
})

test('a list chip filters the open requests and leads on to them', async ({
  page,
}) => {
  const open = page.getByRole('region', { name: 'Open to challenge' })
  const chips = open.getByRole('group', { name: "Show one list's requests" })
  await expect(chips.getByRole('button').first()).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  const chip = chips.getByRole('button').nth(1)
  await chip.click()
  await expect(chip).toHaveAttribute('aria-pressed', 'true')

  // The rows left are one list's, and so is the queue they lead to.
  const rows = open
    .getByRole('list', { name: /^Requests open to challenge/ })
    .getByRole('link')
  await expect(rows.first()).toBeVisible()
  const listsShown = new Set(
    await rows.evaluateAll((links) =>
      links.map((link) =>
        (link.getAttribute('href') ?? '').split('/').slice(0, 4).join('/'),
      ),
    ),
  )
  expect(listsShown.size).toBe(1)
  await expect(open.locator('a[href^="/review?list="]').first()).toBeVisible()
})

test('the buttons under the title go to Browse and the launch page', async ({
  page,
  isMobile,
}) => {
  await page
    .getByRole('main')
    .getByRole('link', { name: 'Browse lists', exact: true })
    .click()
  await expect(page).toHaveURL(/\/browse$/)
  await page.goBack()
  // A phone keeps two buttons under the title; launching is in its menu.
  if (isMobile) await page.getByRole('button', { name: 'Open menu' }).click()
  await page
    .locator(isMobile ? 'body' : 'main')
    .getByRole('link', { name: 'Launch a list' })
    .filter({ visible: true })
    .first()
    .click()
  await expect(page).toHaveURL(/\/launch\/\d+$/)
})
