import {proxySubscription} from '@/lib/platform/subscription-proxy'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function handle(req: Request) {
  return proxySubscription(req, '')
}

export {
  handle as GET,
  handle as HEAD,
  handle as POST,
  handle as PUT,
  handle as PATCH,
  handle as DELETE,
  handle as OPTIONS,
}
