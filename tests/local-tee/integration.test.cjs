const assert = require('node:assert/strict')
const {execFileSync, spawn} = require('node:child_process')
const {createHash, X509Certificate} = require('node:crypto')
const {existsSync, mkdtempSync, readFileSync, rmSync, realpathSync} = require('node:fs')
const {tmpdir} = require('node:os')
const {join, resolve} = require('node:path')
const test = require('node:test')
const tls = require('node:tls')
const {chatModels} = require('../../lib/ai/models.ts')
const {additionalPiiEntities, defaultPiiEntities} = require('../../lib/platform/pii-entities.ts')
const {requestUpstream} = require('../../lib/platform/upstream-transport.ts')

const root = realpathSync(process.env.PRYV_TEE_ROOT || resolve(__dirname, '../../../pryv-tee'))
const venvPython = join(root, '.venv/bin/python')
const python = process.env.PRYV_TEE_PYTHON || (existsSync(venvPython) ? venvPython : 'python3')
const origin = 'https://localhost'
const tlsOnly = process.env.PRYV_TEST_TLS_ONLY === '1'

test('dashboard client with the local pryv-tee checkout', {timeout: 180000}, async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'pryv-local-pair-'))
  t.after(() => rmSync(dir, {recursive: true, force: true}))
  const cert = join(dir, 'cert.pem')
  const key = join(dir, 'key.pem')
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
      '-days',
      '1',
      '-keyout',
      key,
      '-out',
      cert,
    ],
    {stdio: 'ignore'},
  )
  const pem = readFileSync(cert, 'utf8')
  tls.setDefaultCACertificates([pem])
  const spki = new X509Certificate(pem).publicKey.export({type: 'spki', format: 'der'})
  const pin = `sha256//${createHash('sha256').update(spki).digest('base64')}`

  let profile = 'compatibility'
  let mode = 'probe'
  const connect = tls.connect
  const children = []
  t.after(async () => {
    for (const {child} of children) if (child.exitCode === null) child.kill()
    await Promise.all(children.map(({exited}) => exited))
  })
  t.mock.method(tls, 'connect', (options) => {
    const child = spawn(python, [join(__dirname, 'peer.py'), root, cert, key, mode], {
      cwd: dir,
      env: {
        PATH: process.env.PATH,
        HOME: dir,
        PYTHONDONTWRITEBYTECODE: '1',
        PYTHON_DOTENV_DISABLED: '1',
        AWS_EC2_METADATA_DISABLED: 'true',
        PRYV_ENV: 'test',
        SKIP_TESSERACT_CHECK: '1',
        API_CREDIT_PRICE_ID_10: 'synthetic-price',
        NITRO_TLS_PROFILE: profile,
        OPENSSL_CONF: join(root, 'deployment/nitro/tls', `${profile}.cnf`),
      },
      stdio: ['ignore', 'ignore', 'inherit', 'pipe'],
    })
    children.push({
      child,
      exited: new Promise((resolve) => {
        child.once('error', (err) => {
          child.stdio[3]?.destroy(err)
          resolve()
        })
        child.once('exit', resolve)
      }),
    })
    // Replace the TCP dial only. Normal TLS authentication and HTTP parsing run on both sides.
    return connect({...options, socket: child.stdio[3]})
  })

  const probe = new URL('/__local_transport_probe', origin)
  const catalog = Object.fromEntries(chatModels.map((m) => [m.id, m.supportsWebSearch]))
  for (const policy of ['prefer', 'require']) {
    profile = policy === 'prefer' ? 'compatibility' : 'strict'
    await t.test(`${profile} TLS and backend model capabilities`, async () => {
      const response = await requestUpstream(
        probe,
        {method: 'GET'},
        policy,
        policy === 'require' ? pin : undefined,
      )
      assert.equal(response.statusCode, 200)
      assert.deepEqual(await response.body.json(), catalog)
    })
  }
  await t.test('strict TLS rejects a different release key', async () => {
    const wrongPin = `sha256//${Buffer.alloc(32).toString('base64')}`
    await assert.rejects(
      requestUpstream(probe, {method: 'GET'}, 'require', wrongPin),
      /does not match the configured pin/,
    )
  })
  if (tlsOnly) return

  mode = 'application'
  process.env.PRIVATE_API_BASE_URL = origin
  process.env.PRIVATE_API_TLS_SPKI_PIN = pin
  process.env.PRYV_TLS_MODE = 'require'
  await t.test('real Flask billing catalog with synthetic pricing', async () => {
    const response = await requestUpstream(
      new URL('/api/v1/billing/credit-packs', origin),
      {method: 'GET'},
      'require',
      pin,
    )
    assert.equal(response.statusCode, 200)
    assert.deepEqual(await response.body.json(), {
      packs: [{id: 'pack_10', creditMicrousd: 10000000}],
    })
  })
  await t.test('documented redaction types and limits match the backend', async () => {
    const response = await requestUpstream(
      new URL('/v1/chat/completions/capabilities', origin),
      {method: 'GET'},
      'require',
      pin,
    )
    const {media, pii, tools} = await response.body.json()
    assert.deepEqual(pii.defaultEntityTypes, defaultPiiEntities)
    assert.deepEqual(pii.additionalSupportedEntityTypes, additionalPiiEntities)
    assert.equal(media.images.maxBytes, 1_572_864)
    assert.deepEqual(tools.supported, ['web_search'])
  })
  await t.test('dashboard key-management route preserves Flask authorization errors', async () => {
    const {GET} = require('../../app/api/v1/keys/route.ts')
    const response = await GET(new Request('https://dashboard.example/api/v1/keys'))
    assert.equal(response.status, 401)
    assert.equal((await response.json()).error.code, 'missing_wallet_auth')
  })
})
