import assert from 'node:assert/strict'
import {test} from 'node:test'
import {NextRequest} from 'next/server'

Object.assign(process.env, {
  NODE_ENV: 'production',
  AUTH_SECRET: 'unit-test-only-placeholder-secret-value',
  AUTH_ORIGIN: 'https://platform.example.com',
})

async function location(url: string, signedIn = false) {
  const {middleware} = await import('../../middleware')
  const {makeAuthCookieValue} = await import('./server-auth-cookie-issue')
  const cookie = `pryv-auth=${makeAuthCookieValue(`0x${'a'.repeat(40)}`)}`
  const res = await middleware(new NextRequest(url, signedIn ? {headers: {cookie}} : {}))
  return res.headers.get('location')
}

test('the login redirect parameter cannot leave the site', async () => {
  const {getAuthenticatedRedirectTarget} = await import('./redirect-target')
  for (const target of [
    'https://evil.example/sign-in',
    '//evil.example/sign-in',
    '/\\evil.example/sign-in',
    '/%5Cevil.example/sign-in',
    '/\t/evil.example/sign-in',
    '/\n/evil.example/sign-in',
    // Next.js shortens a redirect to its own origin to the path, and "//evil.example" is another site.
    '/.//evil.example/sign-in',
    '/a/..//evil.example/sign-in',
    '/%2e/%5Cevil.example/sign-in',
  ]) {
    assert.equal(getAuthenticatedRedirectTarget(target), '/docs', JSON.stringify(target))
    const url = `https://platform.example.com/login?redirect=${encodeURIComponent(target)}`
    assert.equal(await location(url, true), 'https://platform.example.com/docs')
  }
  assert.equal(getAuthenticatedRedirectTarget('/usage?tab=a//b#c'), '/usage?tab=a//b#c')
})

test('behind a proxy, redirects use the configured origin instead of the bind address', async () => {
  for (const bind of ['https://localhost:1147', 'http://127.0.0.1:1147']) {
    assert.equal(
      await location(`${bind}/docs/mcp`),
      'https://platform.example.com/login?redirect=%2Fdocs%2Fmcp',
    )
    assert.equal(
      await location(`${bind}/login?redirect=/usage`, true),
      'https://platform.example.com/usage',
    )
    assert.equal(
      await location(`${bind}/login?stay=1&redirect=/usage`),
      'https://platform.example.com/login?redirect=%2Fusage',
    )
  }
  // A hosted preview keeps its own address.
  assert.equal(
    await location('https://preview.example.net/docs'),
    'https://preview.example.net/login?redirect=%2Fdocs',
  )
})

test('behind a proxy, AUTH_COOKIE_DOMAIN applies to the public host', async (t) => {
  t.after(() => Reflect.deleteProperty(process.env, 'AUTH_COOKIE_DOMAIN'))
  process.env.AUTH_COOKIE_DOMAIN = 'example.com'
  const {deriveCookieDomainFromHostname} = await import('./cookie-domain')
  assert.equal(deriveCookieDomainFromHostname('localhost'), '.example.com')
  assert.equal(deriveCookieDomainFromHostname('platform.example.com'), '.example.com')
  assert.equal(deriveCookieDomainFromHostname('preview.example.net'), undefined)
})
