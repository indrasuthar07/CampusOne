import { expect, test, type Page } from '@playwright/test'

async function signIn(page: Page) {
  await page.goto('/login')
  await page.getByRole('button', { name: /Demo student/ }).click()
  await expect(page.getByRole('heading', { name: 'Demo student dashboard' })).toBeVisible()
}

test('student finds finance and prepares a request without backend or AI', async ({ page }) => {
  const apiCalls: string[] = []
  await page.route('**/*', route => {
    if (new URL(route.request().url()).origin !== 'http://localhost:4173') {
      apiCalls.push(route.request().url())
      return route.abort()
    }
    return route.continue()
  })
  await signIn(page)
  await page.getByRole('link', { name: 'Browse services' }).click()
  await page.getByRole('searchbox', { name: 'Search' }).fill('fee')
  await expect(page.getByRole('status')).toHaveText('1 service found')
  await page.getByRole('link', { name: 'Financial assistance' }).click()
  await page.getByRole('link', { name: 'Begin a request' }).click()
  await expect(page.getByText('Intended department: Finance Office')).toBeVisible()
  await page.getByRole('textbox', { name: 'Subject', exact: true }).fill('Sample fee question')
  await page.getByRole('textbox', { name: 'Description', exact: true }).fill('What are the next steps for a fictional fee extension?')
  await page.getByRole('button', { name: 'Review sample request' }).click()
  await expect(page.getByRole('heading', { name: 'Sample fee question' })).toBeVisible()
  await expect(page.getByRole('status')).toContainText('Not submitted')
  await page.getByRole('button', { name: 'Edit request' }).click()
  await expect(page.getByRole('textbox', { name: 'Subject', exact: true })).toHaveValue('Sample fee question')
  await page.reload()
  await expect(page.getByRole('textbox', { name: 'Subject', exact: true })).toHaveValue('')
  expect(apiCalls).toEqual([])
})

test('directory filters persist and empty results can be cleared', async ({ page }) => {
  await signIn(page)
  await page.goto('/student/services')
  await expect(page.getByRole('article')).toHaveCount(6)
  await page.getByLabel('Category').selectOption('academics')
  await page.reload()
  await expect(page.getByRole('status')).toHaveText('1 service found')
  await expect(page.getByRole('link', { name: 'Academic support' })).toBeVisible()
  await page.getByRole('searchbox').fill('zzzz')
  await expect(page.getByRole('heading', { name: 'No matches found' })).toBeVisible()
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await expect(page.getByRole('article')).toHaveCount(6)
  await page.goto('/student/services/not-a-service')
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
})

test('directory previews cannot begin requests even through direct links', async ({ page }) => {
  await signIn(page)
  for (const slug of ['mental-wellbeing', 'career-support', 'it-administration']) {
    await page.goto(`/student/services/${slug}`)
    await expect(page.getByText('Directory preview', { exact: true })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Begin a request' })).toHaveCount(0)
    await page.goto(`/student/services/${slug}/request`)
    await expect(page.getByRole('heading', { name: 'Requests are not available' })).toBeVisible()
    await expect(page.getByRole('textbox')).toHaveCount(0)
  }
})

test('resource library has readable guides and honest empty categories', async ({ page }) => {
  await signIn(page)
  await page.getByRole('link', { name: 'Resources', exact: true }).click()
  await expect(page.getByRole('article')).toHaveCount(3)
  await page.getByLabel('Category').selectOption('hostel')
  await expect(page.getByRole('heading', { name: 'Hostel and housing: getting started' })).toBeVisible()
  await page.getByRole('link', { name: 'View service' }).click()
  await page.getByRole('link', { name: 'Begin a request' }).click()
  await expect(page.getByText('Intended department: Hostel Office')).toBeVisible()
  await page.goto('/student/resources?category=wellbeing')
  await expect(page.getByRole('heading', { name: 'No matches found' })).toBeVisible()
})

test('student pages require the student demo account', async ({ page }) => {
  await page.goto('/student/services/financial-assistance/request')
  await expect(page).toHaveURL(/\/login$/)
  await page.getByRole('button', { name: /Finance staff/ }).click()
  await page.goto('/student/resources')
  await expect(page.getByRole('heading', { name: 'Access restricted' })).toBeVisible()
})

test('mobile pages fit and request fields work with the keyboard', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await signIn(page)
  for (const path of ['dashboard', 'services', 'resources', 'services/academic-support', 'services/academic-support/request']) {
    await page.goto(`/student/${path}`)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  }
  await page.getByRole('textbox', { name: 'Subject', exact: true }).focus()
  await page.keyboard.type('Demo attendance question')
  await page.keyboard.press('Tab')
  await expect(page.getByRole('textbox', { name: 'Description', exact: true })).toBeFocused()
  await page.keyboard.type('How would I ask about attendance?')
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Review sample request' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('status')).toContainText('Not submitted')
  await page.goto('/student/dashboard')
  await expect(page.getByRole('heading', { name: 'Demo student dashboard' })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('mobile-dashboard.png'), fullPage: true })
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto('/student/services')
  await expect(page.getByRole('article')).toHaveCount(6)
  await page.screenshot({ path: testInfo.outputPath('desktop-directory.png'), fullPage: true })
})

test('student pages show progress while the bundle loads', async ({ page }) => {
  let release!: () => void
  const ready = new Promise<void>(resolve => { release = resolve })
  await page.route('**/assets/student-portal-*.js', async route => {
    await ready
    await route.continue()
  })
  await page.goto('/login')
  await page.getByRole('button', { name: /Demo student/ }).click()
  try {
    await expect(page.getByRole('status')).toHaveText('Loading student services…')
  } finally { release() }
  await expect(page.getByRole('heading', { name: 'Demo student dashboard' })).toBeVisible()
})

test('failed student bundle shows a recovery action', async ({ page }) => {
  await page.route('**/assets/student-portal-*.js', route => route.abort())
  await page.goto('/student/services')
  await expect(page.getByRole('heading', { name: 'This page could not load' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Reload page' })).toBeVisible()
})
