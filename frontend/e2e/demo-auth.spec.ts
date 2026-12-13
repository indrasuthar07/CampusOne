import { expect, test } from '@playwright/test'

test('demo requires an account and preserves it on reload', async ({ page }) => {
  await page.goto('/student/dashboard')
  await expect(page).toHaveURL(/\/login$/)
  await page.getByRole('button', { name: /Maya Patel/ }).click()
  await expect(page.getByRole('heading', { name: 'How can we help you today, Maya?' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'How can we help you today, Maya?' })).toBeVisible()
  await page.goto('/admin/dashboard')
  await expect(page.getByRole('heading', { name: 'Access restricted' })).toBeVisible()
  await page.getByRole('link', { name: 'Return to your dashboard' }).click()
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page).toHaveURL(/\/login$/)
  await page.goto('/student/dashboard')
  await expect(page).toHaveURL(/\/login$/)
})

test('student and admin have separate workspaces', async ({ page }) => {
  await page.goto('/login')
  await page.getByRole('button', { name: /Maya Patel/ }).click()
  await expect(page.getByRole('button', { name: /Support Assistant/ })).toBeVisible()
  await page.getByRole('button', { name: 'Sign out' }).click()
  await page.getByRole('button', { name: /CampusGuide Admin/ }).click()
  await expect(page.getByRole('heading', { name: 'Dynamic RAG & Support Operations' })).toBeVisible()
})

test('invalid stored demo account is ignored', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => sessionStorage.setItem('campusguide-demo-account', 'superuser'))
  await page.goto('/admin/dashboard')
  await expect(page).toHaveURL(/\/login$/)
})
