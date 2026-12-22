import {privateUpstream} from './private-upstream'
import {proxyRequestToBackend} from './proxy'

const routes = new Map([
  ['', '/stripe/create-checkout-session'],
  ['status', '/subscription-status'],
  ['portal', '/stripe/create-portal-session'],
  ['cancel', '/stripe/cancel-subscription'],
  ['prices', '/stripe/prices'],
  ['details', '/subscription-details'],
])

export function proxySubscription(req: Request, action: string) {
  const target = privateUpstream('subscription')
  const path = routes.get(action)
  if (!target || !path) return new Response(null, {status: 404})
  // Preserve the origin semantics of the legacy subscription rewrites. The dashboard's session cookie
  // stays here: the backend authenticates these routes by wallet signature.
  return proxyRequestToBackend(req, target, path, {
    missingConfigMessage: 'Missing subscription upstream.',
    stripRequestHeaders: ['host', 'content-length', 'cookie'],
    forwardSetCookie: true,
  })
}
