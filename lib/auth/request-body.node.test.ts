import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {before, test} from 'node:test'
import {NextRequest} from 'next/server'

type Handler = (request: NextRequest) => Promise<Response>
const origin = 'https://platform.example.com'
const routes: Record<string, Handler> = {}

before(async () => {
  process.env.AUTH_ORIGIN = origin
  // "server-only" throws outside a Next.js server bundle.
  registerHooks({
    resolve: (name, context, next) => next(name === 'server-only' ? 'node:util' : name, context),
  })
  const [payload, signIn, worldcoin] = await Promise.all([
    import('../../app/(auth)/api/auth/thirdweb/payload/route'),
    import('../../app/(auth)/api/auth/thirdweb/route'),
    import('../../app/api/worldcoin/complete-auth/route'),
  ])
  routes['/api/auth/thirdweb/payload'] = payload.POST
  routes['/api/auth/thirdweb'] = signIn.POST
  routes['/api/worldcoin/complete-auth'] = worldcoin.POST as Handler
})

function post(path: string, body: BodyInit) {
  const init = {method: 'POST', body, duplex: 'half'} as const
  return routes[path](new NextRequest(`${origin}${path}`, init))
}

test('sign-in routes stop reading a large body', async () => {
  for (const path of Object.keys(routes)) {
    let chunks = 0
    let cancelled = false
    const upload = new ReadableStream({
      pull(controller) {
        chunks++
        controller.enqueue(new Uint8Array(16 * 1024).fill(97))
        if (chunks === 1000) controller.close()
      },
      cancel() {
        cancelled = true
      },
    })
    const response = await post(path, upload)
    assert.equal(response.status, 413, path)
    assert.ok(cancelled && chunks < 10, `${path} read ${chunks} chunks`)
  }
})

test('sign-in routes answer ordinary and invalid bodies', async () => {
  const address = `0x${'a'.repeat(40)}`
  const response = await post('/api/auth/thirdweb/payload', JSON.stringify({address, note: 'é'}))
  assert.equal(response.status, 200)
  assert.equal((await response.json()).payload.address.toLowerCase(), address)
  for (const body of ['', '{', '[]']) {
    assert.equal((await post('/api/auth/thirdweb/payload', body)).status, 400)
    assert.equal((await post('/api/auth/thirdweb', body)).status, 401)
    assert.equal((await post('/api/worldcoin/complete-auth', body)).status, 400)
  }
})
