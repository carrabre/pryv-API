import {checkPlaygroundInference} from '@/lib/platform/playground-privacy'
import {privateUpstream} from '@/lib/platform/private-upstream'
import {proxyRequestToBackend} from '@/lib/platform/proxy'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const target = privateUpstream('mpp')
const MISSING_CONFIG_MESSAGE =
  'Missing PRIVATE_MPP_API_BASE_URL (or PRIVATE_API_BASE_URL) for the MPP playground proxy.'

const ALLOWED_MPP_METHODS = new Map<string, readonly string[]>([
  ['v1/models', ['GET', 'HEAD']],
  ['v1/chat/completions', ['POST']],
  ['v1/chat/completions/capabilities', ['GET', 'HEAD']],
  ['v1/pii/preview', ['POST']],
  ['api/v1/keys', ['GET', 'POST']],
])

function buildUpstreamTarget(
  path: string[],
): {pathname: string; allowedMethods: readonly string[]} | null {
  if (!Array.isArray(path) || path.length === 0) return null
  const decodedSegments: string[] = []
  for (const segment of path) {
    if (
      typeof segment !== 'string' ||
      !segment ||
      segment === '.' ||
      segment === '..' ||
      segment.includes('/') ||
      segment.includes('\\')
    ) {
      return null
    }
    decodedSegments.push(segment)
  }
  const normalized = decodedSegments.join('/')
  const allowedMethods = ALLOWED_MPP_METHODS.get(normalized)
  if (!allowedMethods) return null
  return {
    pathname: `/mpp/${decodedSegments.map((segment) => encodeURIComponent(segment)).join('/')}`,
    allowedMethods,
  }
}

async function proxyToBackend(req: Request, pathname: string) {
  return proxyRequestToBackend(req, target, pathname, {
    missingConfigMessage: MISSING_CONFIG_MESSAGE,
  })
}

type RouteContext = {
  params: Promise<{path: string[]}>
}

async function handleRequest(req: Request, {params}: RouteContext) {
  const {path} = await params
  const resolved = buildUpstreamTarget(path)
  if (!resolved) {
    return Response.json(
      {error: {message: 'Invalid MPP proxy path.'}},
      {status: 400, headers: {'Cache-Control': 'no-store'}},
    )
  }
  if (!resolved.allowedMethods.includes(req.method.toUpperCase())) {
    return Response.json(
      {error: {message: 'Method not allowed for this MPP proxy endpoint.'}},
      {
        status: 405,
        headers: {
          Allow: resolved.allowedMethods.join(', '),
          'Cache-Control': 'no-store',
        },
      },
    )
  }
  if (
    resolved.pathname === '/mpp/v1/chat/completions' ||
    resolved.pathname === '/mpp/v1/pii/preview'
  ) {
    const checked = await checkPlaygroundInference(req)
    if (checked instanceof Response) return checked
    return proxyToBackend(checked, resolved.pathname)
  }
  return proxyToBackend(req, resolved.pathname)
}

export async function GET(req: Request, ctx: RouteContext) {
  return handleRequest(req, ctx)
}

export async function HEAD(req: Request, ctx: RouteContext) {
  return handleRequest(req, ctx)
}

export async function POST(req: Request, ctx: RouteContext) {
  return handleRequest(req, ctx)
}
