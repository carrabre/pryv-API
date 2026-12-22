import assert from 'node:assert/strict'
import {test} from 'node:test'
import type {Account} from 'thirdweb/wallets'
import {createApiKey, listApiKeys, revokeApiKey} from './client'

const origin = 'https://api.example.com'
const account = {
  address: `0x${'1'.repeat(40)}`,
  signMessage: async () => '0xsignature',
} as unknown as Account

test('a revocation that the service did not confirm is an error', async (t) => {
  let answer: unknown
  t.mock.method(globalThis, 'fetch', async () => Response.json(answer))
  for (answer of [{success: false}, {}, null]) {
    await assert.rejects(revokeApiKey(origin, account, 'key-1'), /may still work/)
  }
  answer = {success: true}
  await revokeApiKey(origin, account, 'key-1')
})

test('management errors reach the user in both shapes', async (t) => {
  let failure: Response
  t.mock.method(globalThis, 'fetch', async () => failure)
  // The shapes of pryv-tee's key and billing routes.
  failure = Response.json({error: 'Invalid rate limits'}, {status: 400})
  await assert.rejects(createApiKey(origin, account, {name: 'k'}), /^Error: Invalid rate limits$/)
  failure = Response.json(
    {error: 'Storage is unavailable. Try again.', code: 'STORAGE_UNAVAILABLE'},
    {status: 503},
  )
  await assert.rejects(revokeApiKey(origin, account, 'key-1'), /Storage is unavailable/)
  failure = Response.json(
    {error: {message: 'Invalid wallet auth', code: 'TS_EXPIRED'}},
    {status: 403},
  )
  await assert.rejects(listApiKeys(origin, account), {message: 'Invalid wallet auth', status: 403})
  failure = new Response('<p>Not Found</p>', {status: 404})
  await assert.rejects(listApiKeys(origin, account), {message: 'Request failed: 404'})
})
