import {privateUpstream} from '@/lib/platform/private-upstream'
import {proxyRequestToBackend} from '@/lib/platform/proxy'

export const runtime = 'nodejs'

const target = privateUpstream('api')
const MISSING_CONFIG_MESSAGE = 'Missing PRIVATE_API_BASE_URL (server-side proxy target).'

async function proxyToBackend(req: Request, pathname: string) {
  return proxyRequestToBackend(req, target, pathname, {
    missingConfigMessage: MISSING_CONFIG_MESSAGE,
  })
}

export async function DELETE(req: Request, {params}: {params: Promise<{keyId: string}>}) {
  const {keyId} = await params
  return proxyToBackend(req, `/api/v1/keys/${encodeURIComponent(keyId)}`)
}
