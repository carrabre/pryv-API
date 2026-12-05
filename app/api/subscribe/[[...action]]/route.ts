import {proxySubscription} from '@/lib/platform/subscription-proxy'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

async function handle(req: Request, ctx: {params: Promise<{action?: string[]}>}) {
  const {action = []} = await ctx.params
  return proxySubscription(req, action.join('/'))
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
