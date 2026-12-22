import assert from 'node:assert/strict'
import {test} from 'node:test'
import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {POST} from '../../app/api/playground/mpp/[...path]/route'
import {checkPlaygroundInference, requiresVerifiedInference} from './playground-privacy'

function request(body: string, query = '', contentType = 'application/json') {
  return new Request(`https://dashboard.example/api/playground/mpp/v1/chat/completions${query}`, {
    method: 'POST',
    headers: {'Content-Type': contentType},
    body,
  })
}

const paths = [
  ['v1', 'chat', 'completions'],
  ['v1', 'pii', 'preview'],
]

test('neither MPP inference endpoint forwards unsupported privacy requirements', async () => {
  for (const path of paths) {
    for (const [body, query] of [
      [{privacyMode: 'e2ee_private_archive'}],
      [{privacy_mode: 'legacy_plaintext'}],
      [{privacyMode: 'confidential_compute', chat_privacy_mode: 'private_archive'}],
      [{promptPrivacyMode: 'unknown'}],
      [{requireClientVerifiedInference: true}],
      [{skipPiiRedaction: {image: true}}],
      [{no_pii_redaction: true}],
      [{require_client_verified_inference: true}],
      [{}, '?privacyMode=confidential_compute&privacyMode=strict_e2ee'],
      [{}, '?requireClientVerifiedInference=true'],
    ] as const) {
      const res = await POST(request(JSON.stringify(body), query), {
        params: Promise.resolve({path}),
      })
      assert.equal(res.status, 409)
      assert.equal(res.headers.get('cache-control'), 'no-store')
    }
  }
})

test('server and browser settings each disable inference even when the other setting is false', async () => {
  const fields = ['PRYV_REQUIRE_VERIFIED_INFERENCE', 'NEXT_PUBLIC_REQUIRE_VERIFIED_INFERENCE']
  const previous = fields.map((field) => process.env[field])
  try {
    for (const field of fields) process.env[field] = 'false'
    assert.equal(requiresVerifiedInference(), false)
    for (const field of fields) {
      process.env[field] = 'true'
      assert.equal(requiresVerifiedInference(), true)
      for (const path of paths) {
        const req = request('{}')
        assert.equal((await POST(req, {params: Promise.resolve({path})})).status, 409)
        assert.equal(req.bodyUsed, false)
      }
      process.env[field] = 'invalid'
      assert.equal(requiresVerifiedInference(), true)
      process.env[field] = 'false'
    }
  } finally {
    fields.forEach((field, i) => {
      if (previous[i] === undefined) Reflect.deleteProperty(process.env, field)
      else process.env[field] = previous[i]
    })
  }
})

test('verified mode off preserves exact JSON bytes, including payment-bound whitespace', async () => {
  for (const json of [
    '{ "messages": [] }',
    '{"privacyMode":"confidential_compute","messages":[]}',
  ]) {
    const checked = await checkPlaygroundInference(request(json))
    assert.ok(checked instanceof Request)
    assert.equal(await checked.text(), json)
  }
})

test('malformed, unsupported and oversized MPP bodies fail before forwarding', async () => {
  for (const [req, expected] of [
    [request('not JSON'), 400],
    [request('[]'), 400],
    [request('{"messages":[{"content":[{"type":"video_url"}]}]}'), 415],
    [request('{}', '', 'multipart/form-data'), 415],
    [request(`${' '.repeat(10 * 1024 * 1024)}{}`), 413],
  ] as const) {
    const checked = await checkPlaygroundInference(req)
    assert.ok(checked instanceof Response)
    assert.equal(checked.status, expected)
  }
})

test('the initial playground request uses service defaults and the verified-only page omits the form', async (t) => {
  // tsx uses the classic JSX transform outside Next.
  const react = Reflect.get(globalThis, 'React')
  Reflect.set(globalThis, 'React', React)
  const previous = process.env.PRYV_REQUIRE_VERIFIED_INFERENCE
  t.after(() => {
    if (react === undefined) Reflect.deleteProperty(globalThis, 'React')
    else Reflect.set(globalThis, 'React', react)
    if (previous === undefined)
      Reflect.deleteProperty(process.env, 'PRYV_REQUIRE_VERIFIED_INFERENCE')
    else process.env.PRYV_REQUIRE_VERIFIED_INFERENCE = previous
  })
  const {default: Playground} = await import('../../app/(platform)/playground/playground-client')
  const html = renderToStaticMarkup(React.createElement(Playground))
  const preview = html.match(/<pre[^>]*><code>(.*?)<\/code>/s)?.[1]
  assert.ok(preview)
  assert.match(preview, /messages/)
  assert.match(html, /Preview is billed separately/)
  assert.match(html, /Request billed preview/)
  assert.match(html, /\/v1\/pii\/preview/)
  assert.doesNotMatch(html, /Approve preview and send chat|playground-endpoint|previewReceipt/)
  assert.doesNotMatch(preview, /piiEntities/)
  assert.doesNotMatch(html, /video\/\*/)
  process.env.PRYV_REQUIRE_VERIFIED_INFERENCE = 'true'
  const {default: Page} = await import('../../app/(platform)/playground/page')
  const blocked = renderToStaticMarkup(React.createElement(Page))
  assert.match(blocked, /Verified inference required/)
  assert.doesNotMatch(blocked, /playground-prompt/)
})
