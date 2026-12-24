import { expect, test } from './support/test'

/* Browse: which lists, the search, the kind filter, and what is beside them. */

type Page = import('@playwright/test').Page

const lists = (page: Page) => page.getByRole('region', { name: 'Lists' })
const listLinks = (page: Page) =>
  lists(page).locator('a[href^="/tcr/"]').filter({ visible: true })
const which = (page: Page, name: string) =>
  page
    .getByRole('navigation', { name: 'Which lists' })
    .getByRole('link', { name: new RegExp(`^${name} \\d+$`) })

test.beforeEach(async ({ page }) => {
  await page.goto('/browse')
  await expect(listLinks(page).first()).toBeVisible()
  // The order settles as each list's activity arrives.
  await page.waitForLoadState('networkidle')
})

test('opens on the Kleros Verified lists, each carrying the seal', async ({
  page,
}) => {
  await expect(which(page, 'Kleros Verified')).toHaveAttribute(
    'aria-current',
    'true',
  )
  const count = await listLinks(page).count()
  expect(count).toBeGreaterThan(0)
  await expect(
    lists(page)
      .getByRole('img', { name: 'Kleros Verified' })
      .filter({ visible: true }),
  ).toHaveCount(count)
})

test('Community shows the lists without the seal, and says so in the link', async ({
  page,
}) => {
  await which(page, 'Community').click()
  await expect(page).toHaveURL(/trust=community/)
  await expect(listLinks(page).first()).toBeVisible()
  await expect(
    lists(page).getByRole('img', { name: 'Kleros Verified' }),
  ).toHaveCount(0)
  await page.reload()
  await expect(which(page, 'Community')).toHaveAttribute('aria-current', 'true')
})

test('the search narrows the lists as you type', async ({ page }) => {
  const before = await listLinks(page).count()
  await lists(page).getByRole('searchbox').fill('Tokens')
  await expect(listLinks(page).first()).toContainText('Tokens')
  expect(await listLinks(page).count()).toBeLessThan(before)
})

test('the type filter keeps one kind of list', async ({ page }) => {
  await which(page, 'All').click()
  await page.getByRole('combobox', { name: /^Type:/ }).click()
  await page.getByRole('option', { name: /^Stake/ }).click()
  await expect(page).toHaveURL(/type=|kind=|stake/i)
  await page.waitForLoadState('networkidle')
  await expect(
    listLinks(page).filter({ hasText: 'Telegram Chads' }),
  ).toBeVisible()
  await expect(
    listLinks(page).filter({ hasText: 'Kleros Tokens' }),
  ).toHaveCount(0)
})

test('a list opens its own page', async ({ page }) => {
  const first = listLinks(page).first()
  const href = await first.getAttribute('href')
  expect(href).toMatch(/^\/tcr\/\d+\/0x[0-9a-f]{40}$/)
  await first.click()
  await expect(page).toHaveURL(new RegExp(`${href}`))
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
})

test('says how a list is verified, and shows the latest requests', async ({
  page,
}) => {
  await expect(
    page.getByRole('heading', { name: 'Get Kleros Verified' }),
  ).toBeVisible()
  const latest = page.getByRole('region', { name: 'Latest requests' })
  await expect(latest.getByRole('link').first()).toHaveAttribute(
    'href',
    /^\/tcr\/\d+\/0x[0-9a-f]{40}\/0x[0-9a-f]{64}/,
  )
})
