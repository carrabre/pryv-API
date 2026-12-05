import {expect, test} from '@playwright/test'
import {createAuthenticatedContext} from '../helpers'

test('bearer preview and MPP challenge use their configured upstreams', async ({
  browser,
  baseURL,
}) => {
  const {context, page, request} = await createAuthenticatedContext({browser, name: 'transport'})
  try {
    await page.goto(`${baseURL}/playground`)
    await page.getByLabel('Endpoint', {exact: true}).selectOption('preview')
    await page.getByLabel('API key', {exact: true}).fill('synthetic-test-key')
    await page.getByLabel('Prompt', {exact: true}).fill('user@example.test')
    await page.getByRole('button', {name: 'Send request', exact: true}).click()
    await expect(page.getByText('"[EMAIL_ADDRESS]"', {exact: true})).toBeVisible()

    await page.getByLabel('Surface', {exact: true}).selectOption('mpp')
    await page.getByLabel('Endpoint', {exact: true}).selectOption('chat')
    await page.getByRole('button', {name: 'Send request / inspect challenge'}).click()
    await expect(page.getByText('Raw response (status 402)')).toBeVisible()

    await expect(page.getByText(/WWW-Authenticate: Payment synthetic/)).toBeVisible()

    const paid = await request.post(`${baseURL}/api/playground/mpp/v1/chat/completions`, {
      headers: {Authorization: 'Payment synthetic', 'Idempotency-Key': 'browser-test'},
      data: {stream: true, messages: [{role: 'user', content: 'synthetic'}]},
    })
    expect(paid.status()).toBe(200)
    expect(await paid.text()).toContain('event: payment-receipt\ndata: synthetic-receipt')
  } finally {
    await context.close()
  }
})
