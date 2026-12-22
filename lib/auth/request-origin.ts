import type {NextRequest} from 'next/server'
import {PROD} from '@/lib/runtime'

const BIND_ADDRESSES = ['localhost', '127.0.0.1', '[::1]', '0.0.0.0']

// Behind a reverse proxy Next.js reports the address it listens on. Use the configured public origin
// there, and the address of the request everywhere else (local development, hosted previews).
export function publicOrigin(url: Pick<URL, 'hostname' | 'origin'>) {
  const configured = (process.env.AUTH_ORIGIN || process.env.NEXT_PUBLIC_PLATFORM_URL)?.trim()
  return PROD && configured && BIND_ADDRESSES.includes(url.hostname)
    ? new URL(configured).origin
    : url.origin
}

export function getTrustedRequestOrigin(request: NextRequest) {
  const configured = process.env.AUTH_ORIGIN || process.env.NEXT_PUBLIC_PLATFORM_URL
  const candidate = configured?.trim() || request.nextUrl.origin
  const url = new URL(candidate)

  if (url.protocol !== 'https:' && url.hostname !== 'localhost' && url.hostname !== '127.0.0.1') {
    throw new Error('AUTH_ORIGIN must use HTTPS outside local development')
  }

  return {
    domain: url.host,
    uri: url.origin,
  }
}
