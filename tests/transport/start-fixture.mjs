// The browser uses a loopback bearer API; Next connects to a separate hybrid-only HTTPS peer.
import {execFileSync, spawn} from 'node:child_process'
import {mkdtempSync, readFileSync, rmSync} from 'node:fs'
import http from 'node:http'
import https from 'node:https'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

const dir = mkdtempSync(join(tmpdir(), 'pryv-browser-tls-'))
process.on('exit', () => rmSync(dir, {recursive: true, force: true}))
const key = join(dir, 'key.pem')
const cert = join(dir, 'cert.pem')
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
    'subjectAltName=DNS:localhost,IP:127.0.0.1',
    '-keyout',
    key,
    '-out',
    cert,
    '-days',
    '1',
  ],
  {stdio: 'ignore'},
)

const bearer = http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', 'http://localhost:1184')
  res.setHeader('Access-Control-Allow-Headers', 'authorization, content-type')
  if (req.method === 'OPTIONS') {
    res.writeHead(204).end()
    return
  }
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  const body = JSON.parse(Buffer.concat(chunks).toString())
  if (
    req.url !== '/v1/pii/preview' ||
    req.headers.authorization !== 'Bearer synthetic-test-key' ||
    body.piiEntities !== undefined ||
    body.messages?.[0]?.content !== 'user@example.test'
  ) {
    res.writeHead(400).end()
    return
  }
  res.setHeader('content-type', 'application/json')
  res.end(
    JSON.stringify({
      preview: {
        modelId: body.model,
        provider: 'openai',
        reasoning: null,
        contentForModel: '[EMAIL_ADDRESS]',
        previewReceipt: `v1.preview.${Date.now() + 60000}.${'a'.repeat(64)}`,
      },
    }),
  )
})

const mpp = https.createServer(
  {
    cert: readFileSync(cert),
    key: readFileSync(key),
    minVersion: 'TLSv1.3',
    maxVersion: 'TLSv1.3',
    ecdhCurve: 'X25519MLKEM768',
  },
  (req, res) => {
    req.resume()
    if (
      !['/mpp/v1/pii/preview', '/mpp/v1/chat/completions'].includes(req.url) ||
      req.headers.cookie
    ) {
      res.writeHead(400).end()
      return
    }
    if (req.headers.authorization !== 'Payment synthetic') {
      res
        .writeHead(402, {'WWW-Authenticate': 'Payment synthetic'})
        .end('Synthetic payment challenge')
      return
    }
    res.writeHead(200, {'Content-Type': 'text/event-stream'})
    res.end(
      'data: {"choices":[{"delta":{"content":"hello"}}]}\n\nevent: payment-receipt\ndata: synthetic-receipt\n\ndata: [DONE]\n\n',
    )
  },
)

for (const [server, port] of [
  [bearer, 1182],
  [mpp, 1183],
]) {
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, '127.0.0.1', resolve)
  })
}
const child = spawn(
  process.execPath,
  ['node_modules/next/dist/bin/next', 'dev', '--hostname', 'localhost', '--port', '1184'],
  {
    stdio: 'inherit',
    env: {
      ...process.env,
      PLAYWRIGHT: 'True',
      AUTH_ORIGIN: 'http://localhost:1184',
      NEXT_PUBLIC_PLATFORM_URL: 'http://localhost:1184',
      NEXT_PUBLIC_API_BASE_URL: 'http://127.0.0.1:1182',
      NEXT_PUBLIC_TEE_ENCLAVE_URL: '',
      NEXT_PUBLIC_MCP_URL: 'https://mcp.example.com/mcp',
      NEXT_PUBLIC_ENABLE_ANALYTICS: '0',
      NEXT_PUBLIC_THIRDWEB_CLIENT_ID: 'example-client-id',
      THIRDWEB_SECRET_KEY: '',
      PRIVATE_API_BASE_URL: 'https://127.0.0.1:1183',
      PRIVATE_MPP_API_BASE_URL: 'https://127.0.0.1:1183',
      PRIVATE_TEE_ENCLAVE_URL: 'https://127.0.0.1:1183',
      NODE_EXTRA_CA_CERTS: cert,
      PRYV_TLS_MODE: 'require',
    },
  },
)
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal))
child.once('exit', (code) => {
  for (const server of [bearer, mpp]) {
    server.close()
    server.closeAllConnections()
  }
  process.exitCode = code ?? 0
})
