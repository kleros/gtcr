import { expect, test } from './support/test'

/* Review: the entries open to challenge, one after the other. */

test.beforeEach(async ({ page }) => {
  await page.goto('/review')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Review')
  await expect(
    page.getByRole('group', { name: /list/i }).getByRole('button').first(),
  ).toBeVisible()
})

test('says how many are open and what they are worth', async ({ page }) => {
  await expect(page.getByRole('main')).toContainText(
    /\d+ requests? (is|are) open to challenge/,
  )
  await expect(page.getByRole('main')).toContainText(/[\d,.]+ xDAI/)
})

test('one list’s chip leaves only that list, in the address too', async ({
  page,
}) => {
  const chip = page
    .getByRole('group', { name: /list/i })
    .getByRole('button')
    .nth(1)
  await chip.click()
  await expect(chip).toHaveAttribute('aria-pressed', 'true')
  await expect(page).toHaveURL(/list=\d+(:|%3A)0x[0-9a-f]{40}/i)
})

test('opens on the newest requests, the deadline one press away', async ({
  page,
}) => {
  const order = page.getByRole('radiogroup').filter({ hasText: 'Newest' })
  await expect(order.getByRole('radio', { name: 'Newest' })).toBeChecked()
  await order.getByRole('radio', { name: 'Closing soonest' }).click()
  await expect(page).toHaveURL(/sort=closing/)
})
