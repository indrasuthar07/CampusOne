import { expect, test } from '@playwright/test'

test('home links to a working API connection check', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Find your next step.' })).toBeVisible()
  await page.getByRole('link', { name: 'Check development setup' }).click()
  await page.getByRole('button', { name: 'Check API connection' }).click()
  await expect(page.getByRole('status')).toHaveText('Connected. The CampusGuide API is running.')
  expect(errors).toEqual([])
})

test('a direct nested route survives refresh and reports a network failure', async ({ page }) => {
  await page.goto('/status')
  await page.reload()
  await page.route('**/health/live', route => route.abort())
  await page.getByRole('button', { name: 'Check API connection' }).click()
  await expect(page.getByRole('status')).toContainText('Unable to reach the API.')
  await expect(page.getByRole('button', { name: 'Check API connection' })).toBeEnabled()
})

test('unknown pages offer a route home on a phone viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/does-not-exist')
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
  await page.getByRole('link', { name: 'Return home' }).click()
  await expect(page.getByRole('heading', { name: 'Find your next step.' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
