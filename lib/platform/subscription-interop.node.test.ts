import assert from 'node:assert/strict'
import test from 'node:test'
import {createThirdwebClient} from 'thirdweb'
import {privateKeyToAccount} from 'thirdweb/wallets'
import {recoverMessageAddress} from 'viem'
import {generatePrivateKey} from 'viem/accounts'
import {getBillingPortalUrl} from '../subscriptions'

test('billing portal signs the TEE action with the connected account', async (t) => {
  const account = privateKeyToAccount({
    client: createThirdwebClient({clientId: 'synthetic'}),
    privateKey: generatePrivateKey(),
  })
  const fetch = t.mock.method(
    globalThis,
    'fetch',
    async (url: RequestInfo | URL, init?: RequestInit) => {
      assert.equal(url, '/api/subscribe/portal')
      const payload = JSON.parse(String(init?.body))
      assert.equal(payload.walletAddress, account.address)
      assert.equal(payload.userId, account.address)
      assert.match(payload.message, /\| action=stripe_create_portal_session \|/)
      assert.equal(
        await recoverMessageAddress({message: payload.message, signature: payload.signature}),
        account.address,
      )
      return Response.json({url: 'https://billing.example/portal'})
    },
  )
  const options = {account, userId: account.address}
  assert.equal(await getBillingPortalUrl(options), 'https://billing.example/portal')
  await assert.rejects(getBillingPortalUrl({...options, userId: 'other-user'}), /must match/)
  assert.equal(fetch.mock.callCount(), 1)
})
