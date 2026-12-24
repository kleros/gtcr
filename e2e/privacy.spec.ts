import type { Page } from '@playwright/test'
import { expect, test } from './support/test'

/*
 * The privacy notice: reached from every footer, with a switch that is
 * remembered. This build has no analytics key, as a fork or a preview has
 * none, and the notice must not claim otherwise.
 */

/** Loads the page again, once what it asked for is in. */
const reload = async (page: Page) => {
  await page.waitForLoadState('networkidle')
  await page.reload()
}

test('the footer leads to the notice, on the app and the landing page', async ({
  page,
}) => {
  for (const path of ['/guide', '/landing/']) {
    await page.goto(path)
    await page
      .getByRole('contentinfo')
      .getByRole('link', { name: 'Privacy' })
      .click()
    await expect(page).toHaveURL(/\/privacy$/)
    await expect(
      page.getByRole('heading', { level: 1, name: 'Privacy' }),
    ).toBeVisible()
    await page.waitForLoadState('networkidle')
  }
})

test('turning counting off is remembered', async ({ page }) => {
  await page.goto('/privacy')
  const counting = page.getByRole('switch', { name: 'Count my visits' })
  await expect(counting).toBeChecked()
  await expect(counting).toHaveAccessibleDescription(
    /^Curate is not counting visits on this site at the moment\./,
  )

  await counting.click()
  await expect(counting).not.toBeChecked()
  await reload(page)
  await expect(counting).not.toBeChecked()
  await expect(counting).toHaveAccessibleDescription(/^Off\./)

  await counting.click()
  await reload(page)
  await expect(counting).toBeChecked()
})
