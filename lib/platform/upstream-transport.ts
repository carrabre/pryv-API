import {constants, createHash, X509Certificate} from 'node:crypto'
import {checkServerIdentity, createSecureContext, type PeerCertificate} from 'node:tls'
import {isLocalHttp} from './service-url'
import {Agent, request, type Dispatcher} from 'undici'

export type UpstreamTlsMode = 'prefer' | 'require'
export const PQ_TLS13_CIPHERS = 'TLS_AES_256_GCM_SHA384:TLS_CHACHA20_POLY1305_SHA256'
export const COMPAT_TLS13_CIPHERS = `${PQ_TLS13_CIPHERS}:TLS_AES_128_GCM_SHA256`

export function upstreamTlsMode(value = process.env.PRYV_TLS_MODE): UpstreamTlsMode {
  if (value === undefined || value === 'require') return 'require'
  if (value === 'prefer') return value
  throw new Error('Invalid PRYV_TLS_MODE')
}

function tlsOptions(mode: UpstreamTlsMode) {
  return {
    minVersion: 'TLSv1.3' as const,
    maxVersion: 'TLSv1.3' as const,
    ecdhCurve: mode === 'require' ? 'X25519MLKEM768' : 'X25519MLKEM768:X25519:P-256:P-384',
    ciphers: mode === 'require' ? PQ_TLS13_CIPHERS : COMPAT_TLS13_CIPHERS,
    secureOptions: constants.SSL_OP_NO_TICKET | constants.SSL_OP_NO_COMPRESSION,
  }
}

function verifyPinnedKey(pin: string) {
  const prefix = 'sha256//'
  const digest = Buffer.from(pin.slice(prefix.length), 'base64')
  if (digest.length !== 32 || prefix + digest.toString('base64') !== pin) {
    throw new Error('Invalid upstream TLS SPKI pin')
  }
  return (host: string, cert: PeerCertificate) => {
    const identityError = checkServerIdentity(host, cert)
    if (identityError) return identityError
    const spki = new X509Certificate(cert.raw).publicKey.export({format: 'der', type: 'spki'})
    if (!createHash('sha256').update(spki).digest().equals(digest)) {
      return new Error('Upstream TLS public key does not match the configured pin')
    }
  }
}

// Keep sockets authenticated under different release keys in separate pools.
const agents = new Map<string, Agent>()

function dispatcher(mode: UpstreamTlsMode, pin?: string) {
  const policy = pin === undefined ? mode : `pinned:${pin}`
  let agent = agents.get(policy)
  if (!agent) {
    const secureContext = createSecureContext(tlsOptions(mode))
    agent = new Agent({
      connections: 64,
      keepAliveTimeout: 30_000,
      keepAliveMaxTimeout: 120_000,
      pipelining: 1,
      connect: {
        secureContext,
        rejectUnauthorized: true,
        maxCachedSessions: 0,
        checkServerIdentity: pin === undefined ? checkServerIdentity : verifyPinnedKey(pin),
      },
    })
    agents.set(policy, agent)
  }
  return agent
}

type RequestOptions = Pick<Dispatcher.RequestOptions, 'method' | 'body' | 'signal'> & {
  headers?: Record<string, string>
}

// A direct Node client authenticates the configured TLS terminator using WebPKI.
export function requestUpstream(
  url: URL,
  options: RequestOptions,
  mode: UpstreamTlsMode = 'require',
  pin?: string,
) {
  if (process.env.NODE_TLS_REJECT_UNAUTHORIZED === '0') {
    throw new Error('TLS certificate verification cannot be disabled')
  }
  if (mode !== 'prefer' && mode !== 'require') throw new Error('Invalid TLS mode')
  if (pin !== undefined && mode !== 'require') throw new Error('TLS pinning requires hybrid TLS')
  const localDevelopment = mode === 'prefer' && isLocalHttp(url)
  if (url.username || url.password || (url.protocol !== 'https:' && !localDevelopment)) {
    throw new Error('An HTTPS upstream without embedded credentials is required')
  }
  if (
    Object.keys(options.headers ?? {}).some((name) =>
      ['host', ':authority'].includes(name.toLowerCase()),
    )
  ) {
    throw new Error('The request authority must come from the service URL')
  }
  return request(url, {
    method: options.method,
    body: options.body,
    headers: options.headers,
    signal: options.signal,
    dispatcher: dispatcher(mode, pin),
    maxRedirections: 0,
    idempotent: false,
  })
}
