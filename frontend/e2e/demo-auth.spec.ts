import { expect, test } from '@playwright/test'

test('demo requires an account and preserves it on reload', async ({ page }) => {
  await page.goto('/student/dashboard')
  await expect(page).toHaveURL(/\/login$/)
  await page.getByRole('button', { name: /Demo student/ }).click()
  await expect(page.getByRole('heading', { name: 'Demo student dashboard' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Demo student dashboard' })).toBeVisible()
  await page.goto('/admin/dashboard')
  await expect(page.getByRole('heading', { name: 'Access restricted' })).toBeVisible()
  await page.getByRole('link', { name: 'Return to your dashboard' }).click()
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page).toHaveURL(/\/login$/)
  await page.goto('/student/dashboard')
  await expect(page).toHaveURL(/\/login$/)
})

test('staff and admin have separate workspaces', async ({ page }) => {
  await page.goto('/login')
  await page.getByRole('button', { name: /Finance staff/ }).click()
  await expect(page.getByText('Assigned department: Finance Office')).toBeVisible()
  await page.goto('/student/dashboard')
  await expect(page.getByRole('heading', { name: 'Access restricted' })).toBeVisible()
  await page.getByRole('link', { name: 'Return to your dashboard' }).click()
  await page.getByRole('button', { name: 'Sign out' }).click()
  await page.getByRole('button', { name: /Demo administrator/ }).click()
  await expect(page.getByRole('heading', { name: 'Demo administrator dashboard' })).toBeVisible()
})

test('invalid stored demo account is ignored', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => sessionStorage.setItem('campusguide-demo-account', 'superuser'))
  await page.goto('/admin/dashboard')
  await expect(page).toHaveURL(/\/login$/)
})
