import { expect, test, type Page } from '@playwright/test'

async function signIn(page: Page, name: string) {
  await page.goto('/login')
  await page.getByRole('button', { name: new RegExp(name) }).click()
}

async function prepare(page: Page, title: string) {
  await signIn(page, 'Demo student')
  await page.goto('/student/services/financial-assistance/request')
  await page.getByRole('textbox', { name: 'Subject', exact: true }).fill(title)
  await page.getByRole('textbox', { name: 'Description', exact: true }).fill('A fictional fee question for the demonstration.')
  await page.getByRole('button', { name: 'Review sample request' }).click()
}

test('student and staff complete a request across reloads', async ({ page, browser }, testInfo) => {
  const title = `Fee help ${crypto.randomUUID()}`
  await prepare(page, title)
  await page.getByRole('button', { name: 'Submit sample request' }).click()
  await expect(page).toHaveURL(/\/student\/requests\/[a-f0-9-]+$/)
  const id = page.url().split('/').pop()
  await page.reload()
  await expect(page.getByRole('heading', { name: title })).toBeVisible()

  const context = await browser.newContext()
  const staff = await context.newPage()
  try {
    await signIn(staff, 'Finance staff')
    await staff.getByRole('link', { name: title }).click()
    await staff.getByRole('button', { name: 'Start work', exact: true }).click()
    await expect(staff.getByRole('status')).toHaveText('Status updated to in progress.')
    await staff.getByLabel('Visibility').selectOption('internal')
    await staff.getByRole('textbox', { name: 'Message', exact: true }).fill('Private demo note for staff.')
    await staff.getByRole('button', { name: 'Send reply' }).click()
    await expect(staff.getByText('Private demo note for staff.', { exact: true })).toBeVisible()
    await staff.getByLabel('Visibility').selectOption('public')
    await staff.getByRole('textbox', { name: 'Message', exact: true }).fill('Please share a fictional payment date.')
    await staff.getByRole('button', { name: 'Send reply' }).click()
    await expect(staff.getByText('Please share a fictional payment date.', { exact: true })).toBeVisible()
    await staff.getByRole('button', { name: 'Ask for information' }).click()
    await expect(staff.getByRole('status')).toHaveText('Status updated to waiting on student.')
    await page.reload()
    await expect(page.getByText('Please share a fictional payment date.', { exact: true })).toBeVisible()
    await expect(page.getByText('Private demo note for staff.', { exact: true })).toHaveCount(0)
    await page.getByRole('textbox', { name: 'Message', exact: true }).fill('The sample date is next Monday.')
    await page.getByRole('button', { name: 'Send reply' }).click()
    await expect(page.getByText('The sample date is next Monday.', { exact: true })).toBeVisible()
    await staff.getByRole('button', { name: 'Refresh request', exact: true }).click()
    await expect(staff.getByText('The sample date is next Monday.', { exact: true })).toBeVisible()
    await staff.getByRole('button', { name: 'Start work', exact: true }).click()
    await expect(staff.getByRole('textbox', { name: 'Resolution', exact: true })).toBeVisible()
    await staff.getByRole('textbox', { name: 'Resolution', exact: true }).fill('Explained the sample fee process.')
    await staff.getByRole('button', { name: 'Resolve request', exact: true }).click()
    await expect(staff.getByRole('button', { name: 'Close request', exact: true })).toBeVisible()
    await page.reload()
    await expect(page.getByText('Explained the sample fee process.', { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Reopen request' })).toBeVisible()
    await page.setViewportSize({ width: 390, height: 844 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.screenshot({ path: testInfo.outputPath('resolved-request.png'), fullPage: true })
    await staff.getByRole('button', { name: 'Close request', exact: true }).click()
    await expect(staff.getByRole('status')).toHaveText('Status updated to closed.')
    await page.reload()
    await expect(page.getByText('closed', { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Reopen request' })).toHaveCount(0)
    await expect(page.getByRole('textbox', { name: 'Message', exact: true })).toHaveCount(0)
    await page.goto('/student/requests')
    await page.getByRole('combobox', { name: 'Status', exact: true }).selectOption('closed')
    await expect(page.getByRole('link', { name: title })).toHaveAttribute('href', `/student/requests/${id}`)
  } finally { await context.close() }
})

test('retrying a lost submission response uses the original request', async ({ page, request }) => {
  const title = `Retry ${crypto.randomUUID()}`
  await prepare(page, title)
  let originalId = ''
  await page.route('http://localhost:8000/api/v1/requests', async route => {
    const response = await route.fetch()
    originalId = (await response.json()).id
    await route.abort()
  }, { times: 1 })
  await page.getByRole('button', { name: 'Submit sample request' }).click()
  await expect(page.getByRole('alert')).toContainText('could not be reached')
  await page.getByRole('button', { name: 'Submit sample request' }).click()
  await expect(page).toHaveURL(new RegExp(`/student/requests/${originalId}$`))
  const response = await request.get('http://localhost:8000/api/v1/requests/me?limit=100', { headers: { Authorization: 'Bearer demo-student' } })
  expect((await response.json()).items.filter((item: { title: string }) => item.title === title)).toHaveLength(1)
})

test('conflicting replies retain the draft and transfers change queue access', async ({ page, request }) => {
  const created = await request.post('http://localhost:8000/api/v1/requests', {
    headers: { Authorization: 'Bearer demo-student', 'Idempotency-Key': crypto.randomUUID() },
    data: { service_id: '20000000-0000-4000-8000-000000000001', title: `Transfer ${crypto.randomUUID()}`, description: 'A sample transfer.' },
  })
  const item = await created.json()
  await signIn(page, 'Finance staff')
  await page.goto(`/staff/requests/${item.id}`)
  await page.getByRole('textbox', { name: 'Message', exact: true }).fill('Keep this draft after a conflict.')
  const changed = await request.patch(`http://localhost:8000/api/v1/requests/${item.id}/status`, {
    headers: { Authorization: 'Bearer demo-staff' }, data: { status: 'in_progress', expected_revision: 1 },
  })
  expect(changed.status()).toBe(200)
  await page.getByRole('button', { name: 'Send reply' }).click()
  await expect(page.getByRole('alert')).toContainText('changed')
  await expect(page.getByRole('textbox', { name: 'Message', exact: true })).toHaveValue('Keep this draft after a conflict.')
  await page.getByRole('button', { name: 'Refresh request', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Ask for information' })).toBeVisible()
  await page.getByRole('button', { name: 'Send reply' }).click()
  await expect(page.getByText('Keep this draft after a conflict.', { exact: true })).toBeVisible()
  await page.getByRole('combobox', { name: 'Department', exact: true }).selectOption('10000000-0000-4000-8000-000000000002')
  await page.getByRole('button', { name: 'Reassign request', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('reassigned')
  await expect(page.getByRole('alert')).toContainText('unavailable')
  await page.getByRole('button', { name: 'Sign out' }).click()
  await page.getByRole('button', { name: /Academic staff/ }).click()
  await expect(page.getByRole('link', { name: item.title })).toBeVisible()
})
