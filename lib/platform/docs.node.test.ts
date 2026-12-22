import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {stripTypeScriptTypes} from 'node:module'
import {before, test} from 'node:test'
import React, {type ComponentType} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {additionalPiiEntities, defaultPiiEntities} from './pii-entities'
import {PREVIEW_FEE} from './pricing'

const pages: Record<string, string> = {}
const llms = readFileSync('public/llms-full.txt', 'utf8')

before(async () => {
  Reflect.set(globalThis, 'React', React)
  const modules: Record<string, Promise<{default: ComponentType}>> = {
    quickstart: import('../../app/(platform)/docs/quickstart/page'),
    reference: import('../../app/(platform)/docs/reference/page'),
    endpoints: import('../../app/(platform)/docs/reference/api/page'),
    chat: import('../../app/(platform)/docs/reference/api/chat/page'),
    privacy: import('../../app/(platform)/docs/reference/api/privacy/page'),
    operations: import('../../app/(platform)/docs/reference/operations/page'),
    mcp: import('../../app/(platform)/docs/mcp/reference/page'),
    mppChat: import('../../app/(platform)/docs/mpp/reference/chat/page'),
    mpp: import('../../app/(platform)/docs/mpp/reference/page'),
    playground: import('../../app/(platform)/playground/playground-client'),
  }
  for (const [name, module] of Object.entries(modules)) {
    pages[name] = renderToStaticMarkup(React.createElement((await module).default))
  }
})

/** The code blocks of a page, as a developer copies them. */
function samples(page: string) {
  return [...pages[page].matchAll(/<pre[^>]*>\s*<code>([\s\S]*?)<\/code>/g)].map(([, code]) =>
    code
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#x27;/g, "'")
      .replace(/&amp;/g, '&'),
  )
}

async function run(page: string, start: string) {
  const code = samples(page).find((sample) => sample.startsWith(start))
  assert.ok(code, `${page} has no sample that starts with "${start}"`)
  const js = Buffer.from(stripTypeScriptTypes(code)).toString('base64')
  return import(`data:text/javascript;base64,${js}`)
}

test('the documented redaction lists are complete, and no sample switches defaults off', () => {
  for (const name of ['privacy', 'mcp']) {
    assert.ok(pages[name].includes(defaultPiiEntities.join(', ')), name)
    assert.ok(pages[name].includes(additionalPiiEntities.join(', ')), name)
  }
  assert.ok(llms.includes(defaultPiiEntities.join(', ')))
  assert.ok(llms.includes(additionalPiiEntities.join(', ')))
  for (const name of Object.keys(pages)) {
    // Your own list replaces the defaults, so a copied "piiEntities" hides less, not more.
    assert.doesNotMatch(samples(name).join('\n'), /pii_?entities/i, name)
  }
})

test('the preview fee stands on the button and wherever previews are documented', () => {
  assert.match(pages.playground, /Request billed preview \(\$0\.05\)/)
  for (const name of ['quickstart', 'reference', 'endpoints', 'privacy', 'mpp']) {
    assert.ok(pages[name].includes(PREVIEW_FEE), name)
  }
  assert.ok(llms.includes(PREVIEW_FEE))
})

test('the streaming sample rejects failed and cut-off answers', async (t) => {
  const {streamChatCompletion} = await run('chat', 'export async function streamChatCompletion')
  const text = (content: string) => `data: {"choices":[{"delta":{"content":"${content}"}}]}\n\n`
  const failure =
    'data: {"error":{"message":"Insufficient credits","code":"insufficient_credits"}}\n\n'
  const done = 'data: [DONE]\n\n'
  const stream = async (...frames: string[]) => {
    t.mock.method(globalThis, 'fetch', async () => new Response(frames.join('')))
    let output = ''
    await streamChatCompletion('https://api.example.com', 'key', {}, (delta: string) => {
      output += delta
    })
    return output
  }
  assert.equal(await stream(text('Take one'), text(' daily.'), done), 'Take one daily.')
  await assert.rejects(stream(text('Take one'), failure, done), /insufficient_credits/)
  await assert.rejects(stream(text('Take one')), /ended before/)
})

test('the preview sample is complete and reports refusals', async (t) => {
  const {piiPreview} = await run('privacy', 'export async function piiPreview')
  let answer = Response.json({preview: {cleanPrompt: 'Mail <EMAIL_ADDRESS_1>'}})
  const fetch = t.mock.method(globalThis, 'fetch', async () => answer)
  const result = await piiPreview('https://api.example.com', 'key', {model: 'gpt-6.2-sol'})
  assert.equal(result.preview.cleanPrompt, 'Mail <EMAIL_ADDRESS_1>')
  const [url, init] = fetch.mock.calls[0].arguments as unknown as [string, RequestInit]
  assert.equal(url, 'https://api.example.com/v1/pii/preview')
  assert.equal(new Headers(init.headers).get('content-type'), 'application/json')
  answer = Response.json({error: {code: 'insufficient_credits'}}, {status: 402})
  await assert.rejects(
    piiPreview('https://api.example.com', 'key', {}),
    /402.*insufficient_credits/,
  )
})

test('the wallet sample signs the format that pryv-tee accepts', async () => {
  const [sample] = samples('reference').filter((code) => code.includes('signMessage'))
  const start = sample.indexOf('const message = ')
  const message = new Function(
    `${sample.slice(start, sample.indexOf('\n\n', start))}; return message`,
  )()
  // wallet_auth.py compares the whole text, character for character.
  assert.match(
    message,
    /^Pryv API key mgmt \| action=create \| keyId= \| nonce=[0-9a-f-]{36} \| ts=\d{4}-\d\d-\d\dT[\d:.]+Z$/,
  )
})
