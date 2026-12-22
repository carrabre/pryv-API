import {Readable} from 'node:stream'
import type {ReadableStream as NodeReadableStream} from 'node:stream/web'
import type {Dispatcher} from 'undici'
import type {PrivateUpstream} from './private-upstream'
import {isLocalHttp} from './service-url'
import {requestUpstream, upstreamTlsMode} from './upstream-transport'

const DEFAULT_STRIPPED_REQUEST_HEADERS = [
  'content-length',
  'cookie',
  'host',
  'origin',
  'referer',
] as const
const DEFAULT_HOP_BY_HOP_HEADERS = [
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
] as const
const PRIVATE_RESPONSE_HEADERS = ['server', 'x-powered-by', 'x-vercel-id'] as const

type ProxyRequestOptions = {
  missingConfigMessage: string
  forwardSetCookie?: boolean
  stripRequestHeaders?: readonly string[]
}

export async function proxyRequestToBackend(
  req: Request,
  target: PrivateUpstream | null,
  pathname: string,
  {
    missingConfigMessage,
    forwardSetCookie = false,
    stripRequestHeaders = DEFAULT_STRIPPED_REQUEST_HEADERS,
  }: ProxyRequestOptions,
) {
  if (!target) {
    return Response.json(
      {error: {message: missingConfigMessage}},
      {status: 500, headers: {'Cache-Control': 'no-store'}},
    )
  }

  const url = new URL(`${target.baseUrl}${pathname}`)
  url.search = new URL(req.url).search

  const headers = new Headers(req.headers)
  const connectionHeaders = (headers.get('connection') ?? '')
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean)
  for (const header of [
    ...DEFAULT_HOP_BY_HOP_HEADERS,
    ...connectionHeaders,
    ...stripRequestHeaders,
  ]) {
    headers.delete(header)
  }

  const method = req.method as Dispatcher.HttpMethod
  let upstream: Dispatcher.ResponseData
  try {
    const configuredMode = upstreamTlsMode()
    // Compatibility is restricted to explicitly enabled HTTP loopback fixtures.
    const mode = target.pin === undefined && isLocalHttp(url) ? configuredMode : 'require'
    upstream = await requestUpstream(
      url,
      {
        method,
        headers: Object.fromEntries(headers),
        body: req.body ? Readable.fromWeb(req.body as NodeReadableStream<Uint8Array>) : null,
        signal: req.signal,
      },
      mode,
      target.pin,
    )
    // A browser following a 307/308 could replay a wallet or payment request over another hop.
    if (upstream.headers.location && [301, 302, 303, 307, 308].includes(upstream.statusCode)) {
      upstream.body.resume()
      return Response.json(
        {error: {message: 'Upstream redirects are disabled.'}},
        {status: 502, headers: {'Cache-Control': 'no-store'}},
      )
    }
  } catch {
    return Response.json(
      {error: {message: 'Failed to reach the configured upstream.'}},
      {status: 502, headers: {'Cache-Control': 'no-store'}},
    )
  }

  const responseHeaders = new Headers()
  for (const [name, value] of Object.entries(upstream.headers)) {
    if (Array.isArray(value)) {
      for (const item of value) responseHeaders.append(name, item)
    } else if (value !== undefined) {
      responseHeaders.set(name, value)
    }
  }
  const upstreamConnectionHeaders = (responseHeaders.get('connection') ?? '')
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean)
  for (const header of [
    ...DEFAULT_HOP_BY_HOP_HEADERS,
    ...upstreamConnectionHeaders,
    ...PRIVATE_RESPONSE_HEADERS,
  ]) {
    responseHeaders.delete(header)
  }

  if (!forwardSetCookie) responseHeaders.delete('set-cookie')
  responseHeaders.set('cache-control', 'no-store')

  const {body, statusCode} = upstream
  if (method === 'HEAD' || [204, 205, 304].includes(statusCode)) {
    body.resume()
    return new Response(null, {status: statusCode, headers: responseHeaders})
  }
  return new Response(Readable.toWeb(body) as ReadableStream<Uint8Array>, {
    status: statusCode,
    headers: responseHeaders,
  })
}
