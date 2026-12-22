import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash, createPublicKey} from 'node:crypto'
import {mkdtempSync, readFileSync, rmSync} from 'node:fs'
import {createServer} from 'node:https'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {duplexPair} from 'node:stream'
import {test} from 'node:test'
import tls from 'node:tls'
import {PQ_TLS13_CIPHERS, requestUpstream, upstreamTlsMode} from './upstream-transport'
import {serviceBaseUrl} from './service-url'
import {readChatStream} from './chat-stream'

test('TLS policies and URL validation fail closed', () => {
  assert.equal(upstreamTlsMode('require'), 'require')
  assert.throws(() => upstreamTlsMode('required'))
  assert.throws(
    () =>
      requestUpstream(new URL('https://api.example'), {
        method: 'GET',
        headers: {Host: 'other.example'},
      }),
    /authority/,
  )
  assert.throws(
    () =>
      requestUpstream(new URL('https://api.example'), {
        method: 'GET',
        headers: {':authority': 'other.example'},
      }),
    /authority/,
  )
  for (const url of ['http://localhost/', 'http://api.example/', 'https://user@api.example/']) {
    assert.throws(() => requestUpstream(new URL(url), {method: 'POST', body: 'synthetic'}))
  }
  assert.throws(
    () => requestUpstream(new URL('http://127.0.0.1:5000/'), {method: 'POST'}, 'require'),
    /HTTPS upstream/,
  )
  const prev = process.env.NODE_TLS_REJECT_UNAUTHORIZED
  process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'
  try {
    assert.throws(
      () => requestUpstream(new URL('https://api.example'), {method: 'GET'}),
      /verification cannot be disabled/,
    )
  } finally {
    if (prev === undefined) Reflect.deleteProperty(process.env, 'NODE_TLS_REJECT_UNAUTHORIZED')
    else process.env.NODE_TLS_REJECT_UNAUTHORIZED = prev
  }
})

test('public and private service configuration rejects insecure remote origins', () => {
  assert.equal(serviceBaseUrl('  '), null)
  assert.equal(
    serviceBaseUrl('https://api.example/base/?ignored=1#fragment'),
    'https://api.example/base',
  )
  for (const url of [
    'http://api.example',
    'http://localhost.example',
    'https://user@api.example',
    'file:///tmp/service',
  ]) {
    assert.throws(() => serviceBaseUrl(url), /HTTPS service URL/)
  }
})

test('authenticated upstream transport and MPP forwarding', {timeout: 30000}, async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'pryv-tls-'))
  t.after(() => rmSync(dir, {recursive: true, force: true}))
  function identity(name: string) {
    const key = join(dir, `${name}.key.pem`)
    const cert = join(dir, `${name}.cert.pem`)
    execFileSync(
      'openssl',
      [
        'req',
        '-x509',
        '-newkey',
        'ec',
        '-pkeyopt',
        'ec_paramgen_curve:P-256',
        '-nodes',
        '-subj',
        '/CN=localhost',
        '-addext',
        'subjectAltName=DNS:localhost',
        '-keyout',
        key,
        '-out',
        cert,
        '-days',
        '1',
      ],
      {stdio: 'ignore'},
    )
    return {key: readFileSync(key), cert: readFileSync(cert)}
  }
  const trusted = identity('trusted')
  const unknown = identity('untrusted')
  const pinFor = (key: Buffer) =>
    `sha256//${createHash('sha256')
      .update(createPublicKey(key).export({format: 'der', type: 'spki'}))
      .digest('base64')}`
  const pin = pinFor(trusted.key)
  const otherPin = pinFor(unknown.key)
  const previousRoots = tls.getCACertificates()
  // Added in Node 24.5; the project's Node typings also support older runtimes.
  const {setDefaultCACertificates} = tls as typeof tls & {
    setDefaultCACertificates(roots: string[]): void
  }
  setDefaultCACertificates([trusted.cert.toString()])
  t.after(() => setDefaultCACertificates(previousRoots))

  const received: Array<{
    path: string
    cookie?: string
    auth?: string
    body: string
    key?: string
  }> = []
  const sse =
    'data: {"choices":[{"delta":{"content":"hello"}}]}\r\n\r\ndata: [DONE]\n\nevent: payment-receipt\ndata: {"amount":1}\n\n'
  const negotiatedCiphers: Array<string | undefined> = []
  const peer = (
    group: string,
    version: 'TLSv1.3' | 'TLSv1.2' = 'TLSv1.3',
    credentials = trusted,
    ciphers?: string,
  ) => {
    const server = createServer(
      {
        ...credentials,
        minVersion: version,
        maxVersion: version,
        ecdhCurve: group,
        ...(ciphers ? {ciphers} : {}),
      },
      async (req, res) => {
        let body = ''
        for await (const part of req) body += part
        received.push({
          path: req.url ?? '',
          cookie: req.headers.cookie,
          auth: req.headers.authorization,
          body,
          key: req.headers['idempotency-key']?.toString(),
        })
        res.setHeader('Connection', 'close')
        if (req.url === '/subscription-details') {
          res.writeHead(307, {location: 'http://untrusted.example/retry'}).end()
          return
        }
        if (req.url?.startsWith('/mpp/') && !req.headers.authorization) {
          res.writeHead(402, {
            'WWW-Authenticate': 'Payment synthetic',
            'Set-Cookie': 'private=value',
            'Cache-Control': 'public, max-age=3600',
          })
          res.end('payment required')
        } else {
          res.writeHead(200, {'Content-Type': 'text/event-stream'})
          res.end(sse)
        }
      },
    )
    server.on('secureConnection', (socket) => {
      negotiatedCiphers.push(socket.getCipher()?.standardName)
    })
    return server
  }

  const peers = [
    peer('X25519MLKEM768'),
    peer('X25519'),
    peer('X25519', 'TLSv1.2'),
    peer('X25519MLKEM768', 'TLSv1.3', unknown),
    peer('X25519MLKEM768', 'TLSv1.3', trusted, 'TLS_AES_128_GCM_SHA256'),
  ]
  const ports: number[] = []
  if (process.env.PRYV_TEST_IN_MEMORY === '1') {
    // Substitute only the network wire on hosts that prohibit listening sockets.
    // Undici, certificate checks, negotiation, HTTP parsing and application code are real.
    const connect = tls.connect
    const secureConnect = (options: tls.ConnectionOptions) => {
      const server = peers[ports.indexOf(Number(options.port))]
      assert.ok(server)
      const [clientWire, serverWire] = duplexPair()
      server.emit('connection', serverWire)
      return connect({...options, socket: clientWire})
    }
    t.mock.method(tls, 'connect', secureConnect)
    ports.push(41001, 41002, 41003, 41004, 41005)
  } else {
    for (const server of peers) {
      await new Promise<void>((resolve, reject) => {
        server.once('error', reject)
        server.listen(0, '127.0.0.1', resolve)
      })
      const address = server.address()
      assert.ok(address && typeof address !== 'string')
      ports.push(address.port)
      t.after(() => {
        server.closeAllConnections()
        server.close()
      })
    }
  }

  const [hybrid, classical, oldTls, untrusted, aes128Hybrid] = ports.map(
    (port) => new URL(`https://localhost:${port}`),
  )
  const post = {
    method: 'POST',
    body: '{ "messages": [{"role":"user","content":"synthetic prompt"}] }',
  } as const
  for (const mode of ['prefer', 'require'] as const) {
    assert.equal(await (await requestUpstream(hybrid, post, mode)).body.text(), sse)
    assert.ok(
      PQ_TLS13_CIPHERS.split(':').includes(negotiatedCiphers.at(-1) ?? ''),
      `expected 256-bit TLS 1.3 cipher, got ${negotiatedCiphers.at(-1)}`,
    )
  }
  assert.equal(await (await requestUpstream(classical, post, 'prefer')).body.text(), sse)
  assert.equal(await (await requestUpstream(aes128Hybrid, post, 'prefer')).body.text(), sse)
  assert.equal(await (await requestUpstream(hybrid, post, 'require', pin)).body.text(), sse)
  const accepted = received.length
  assert.throws(() => requestUpstream(hybrid, post, 'require', ''), /Invalid upstream TLS SPKI pin/)
  assert.throws(() => requestUpstream(classical, post, 'prefer', pin), /requires hybrid TLS/)
  await assert.rejects(requestUpstream(aes128Hybrid, post, 'require'), /handshake|cipher/i)
  await assert.rejects(requestUpstream(hybrid, post, 'require', otherPin), /public key/)
  await assert.rejects(requestUpstream(untrusted, post, 'require', otherPin), {
    code: 'DEPTH_ZERO_SELF_SIGNED_CERT',
  })
  await assert.rejects(requestUpstream(classical, post), /handshake failure|no suitable key share/i)
  await assert.rejects(requestUpstream(oldTls, post, 'prefer'), /protocol version/i)
  await assert.rejects(requestUpstream(untrusted, post), {code: 'DEPTH_ZERO_SELF_SIGNED_CERT'})
  const wrongName = new URL(hybrid)
  wrongName.hostname = '127.0.0.1'
  await assert.rejects(requestUpstream(wrongName, post), {code: 'ERR_TLS_CERT_ALTNAME_INVALID'})
  await assert.rejects(requestUpstream(wrongName, post, 'require', pin), {
    code: 'ERR_TLS_CERT_ALTNAME_INVALID',
  })
  assert.equal(received.length, accepted)

  process.env.PRYV_TLS_MODE = 'require'
  process.env.PRIVATE_MPP_API_BASE_URL = hybrid.origin
  process.env.PRIVATE_MPP_TLS_SPKI_PIN = pin
  process.env.PRIVATE_API_BASE_URL = classical.origin
  const mpp = await import('../../app/api/playground/mpp/[...path]/route')
  const path = '/mpp/v1/chat/completions'
  const proxy = (authorization?: string) =>
    mpp.POST(
      new Request('https://dashboard.example/proxy?stream=1', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          cookie: 'private-session',
          'Idempotency-Key': 'synthetic-id',
          ...(authorization ? {authorization} : {}),
        },
        body: post.body,
      }),
      {params: Promise.resolve({path: ['v1', 'chat', 'completions']})},
    )

  const challenge = await proxy()
  assert.equal(challenge.status, 402)
  assert.equal(challenge.headers.get('Cache-Control'), 'no-store')
  assert.equal(challenge.headers.get('WWW-Authenticate'), 'Payment synthetic')
  assert.equal(challenge.headers.get('Set-Cookie'), null)
  assert.equal(await challenge.text(), 'payment required')
  const paid = await proxy('Payment synthetic-proof')
  assert.equal(paid.status, 200)
  assert.ok(paid.body)
  let result = {output: '', raw: ''}
  await readChatStream(paid.body, (output, raw) => {
    result = {output, raw}
  })
  assert.deepEqual(result, {output: 'hello', raw: sse})
  assert.equal(received.length, accepted + 2)
  assert.deepEqual(received.at(-1), {
    path: `${path}?stream=1`,
    cookie: undefined,
    auth: 'Payment synthetic-proof',
    body: post.body,
    key: 'synthetic-id',
  })

  const keys = await import('../../app/api/v1/keys/route')
  const beforeFailure = received.length
  const unavailable = await keys.POST(new Request('https://dashboard.example/api/v1/keys', post))
  assert.equal(unavailable.status, 502)
  assert.equal(received.length, beforeFailure)

  const {proxySubscription} = await import('./subscription-proxy')
  process.env.PRIVATE_TEE_ENCLAVE_URL = hybrid.origin
  const billing = new Request('https://dashboard.example/api/subscribe/status?test=1', {
    headers: {cookie: 'synthetic-session'},
  })
  const status = await proxySubscription(billing, 'status')
  assert.equal(status.status, 200)
  await status.text()
  assert.equal(received.at(-1)?.path, '/subscription-status?test=1')
  assert.equal(received.at(-1)?.cookie, undefined)
  assert.equal((await proxySubscription(billing, 'unsupported')).status, 404)
  const redirect = await proxySubscription(
    new Request('https://dashboard.example/api/subscribe/details', post),
    'details',
  )
  assert.equal(redirect.status, 502)
  assert.equal(redirect.headers.get('location'), null)

  Reflect.deleteProperty(process.env, 'PRYV_TLS_MODE')
  assert.equal(upstreamTlsMode(), 'require')
  assert.equal(
    (await keys.POST(new Request('https://dashboard.example/api/v1/keys', post))).status,
    502,
  )
  process.env.PRYV_TLS_MODE = 'prefer'
  const beforeCompatibility = received.length
  assert.equal(
    (await keys.POST(new Request('https://dashboard.example/api/v1/keys', post))).status,
    502,
  )
  assert.equal(received.length, beforeCompatibility)
  process.env.PRIVATE_TEE_TLS_SPKI_PIN = otherPin
  const beforePinFailure = received.length
  assert.equal((await proxySubscription(billing, 'status')).status, 502)
  assert.equal(received.length, beforePinFailure)
  Reflect.deleteProperty(process.env, 'PRIVATE_TEE_ENCLAVE_URL')
  assert.throws(() => proxySubscription(billing, 'status'), /requires its own upstream URL/)
  Reflect.deleteProperty(process.env, 'PRIVATE_TEE_TLS_SPKI_PIN')
  process.env.PRIVATE_API_TLS_SPKI_PIN = pin
  // Falling back to the API target must inherit its pin and strict group policy.
  assert.equal((await proxySubscription(billing, 'status')).status, 502)
  assert.equal(received.length, beforePinFailure)
})
