import {privateUpstream} from '@/lib/platform/private-upstream'
import {proxyRequestToBackend} from '@/lib/platform/proxy'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const target = privateUpstream('mpp')
const MISSING_CONFIG_MESSAGE =
  'Missing PRIVATE_MPP_API_BASE_URL (or PRIVATE_API_BASE_URL) for the MPP playground proxy.'

const ALLOWED_MPP_PATHS = new Set([
  'v1/models',
  'v1/chat/completions',
  'v1/chat/completions/capabilities',
  'v1/pii/preview',
  'api/v1/keys',
])

function buildUpstreamPath(path: string[]): string | null {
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
  if (!ALLOWED_MPP_PATHS.has(normalized)) return null
  return `/mpp/${decodedSegments.map((segment) => encodeURIComponent(segment)).join('/')}`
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
  const upstreamPath = buildUpstreamPath(path)
  if (!upstreamPath) {
    return Response.json({error: {message: 'Invalid MPP proxy path.'}}, {status: 400})
  }
  return proxyToBackend(req, upstreamPath)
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

export async function PUT(req: Request, ctx: RouteContext) {
  return handleRequest(req, ctx)
}

export async function PATCH(req: Request, ctx: RouteContext) {
  return handleRequest(req, ctx)
}

export async function DELETE(req: Request, ctx: RouteContext) {
  return handleRequest(req, ctx)
}
