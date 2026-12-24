import { CURATOR } from './routes'
import { expect, test } from './support/test'

/* An address: what the lists say about it, a governor's lists, and an active
   curator's record. */

test('a contract’s address opens on what the lists say about it', async ({
  page,
}) => {
  await page.goto('/address/0x000000000022d473030f116ddee9f6b43ac78ba3')
  const listed = page.locator('section', {
    has: page.getByRole('heading', { name: 'On the lists' }),
  })
  await expect(listed).toContainText('Address Tags')
  await expect(
    listed.getByRole('link', { name: /Permit2/ }).first(),
  ).toHaveAttribute('href', /^\/tcr\/100\/0x/)
})

test('a governor’s profile lists the lists it governs', async ({ page }) => {
  await page.goto(CURATOR)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(
    page.getByText('Governor', { exact: true }).first(),
  ).toBeVisible()
  await expect(
    page.getByRole('heading', { name: 'Governed lists' }),
  ).toBeVisible()
  const governed = page.getByRole('link', { name: /Address Tags/ }).first()
  await expect(governed).toBeVisible()
})

test('an active curator’s profile has their activity, searchable', async ({
  page,
}) => {
  // The most active curator of the dashboard's chart range.
  await page.goto('/')
  await page
    .getByRole('region', { name: 'Top curators' })
    .getByRole('link')
    .first()
    .click()
  await expect(page).toHaveURL(/\/address\/0x[0-9a-f]{40}$/)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

  const search = page
    .getByRole('searchbox')
    .or(page.getByRole('textbox', { name: /Search/ }))
    .first()
  await expect(search).toBeVisible()
  await search.fill('zzzz-no-such-entry')
  await expect(page).toHaveURL(/q=zzzz-no-such-entry/)
  // The field's own clear button, and the empty state's.
  const clear = page.getByRole('button', { name: 'Clear the search' })
  await expect(clear).toHaveCount(2)
  await clear.last().click()
  await expect(page).not.toHaveURL(/q=/)
})
