import {privateUpstream} from '@/lib/platform/private-upstream'
import {proxyRequestToBackend} from '@/lib/platform/proxy'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const target = privateUpstream('mpp')
const MISSING_CONFIG_MESSAGE =
  'Missing PRIVATE_MPP_API_BASE_URL (or PRIVATE_API_BASE_URL) for the MPP playground proxy.'

function buildUpstreamPath(path: string[]) {
  return `/mpp/${path.map((segment) => encodeURIComponent(segment)).join('/')}`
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
  return proxyToBackend(req, buildUpstreamPath(path))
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
