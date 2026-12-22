// Dashboard TLS authenticates the gateway. It cannot verify enclave execution.
export function requiresVerifiedInference() {
  return [
    process.env.PRYV_REQUIRE_VERIFIED_INFERENCE,
    process.env.NEXT_PUBLIC_REQUIRE_VERIFIED_INFERENCE,
  ].some((value) => value !== undefined && value !== 'false')
}

function error(status: number, message: string) {
  return Response.json({error: {message}}, {status, headers: {'Cache-Control': 'no-store'}})
}

function unsupportedPrivacy([key, value]: [string, unknown]) {
  switch (key.toLowerCase().replaceAll('_', '').replaceAll('-', '')) {
    case 'privacymode':
    case 'promptprivacymode':
    case 'chatprivacymode':
      return value !== 'confidential_compute'
    case 'skippiiredaction':
    case 'nopiiredaction':
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        return Object.values(value).some((skip) => skip !== false)
      }
      return value !== false && value !== 'false'
    case 'requireclientverifiedinference':
    case 'clientverifiedinference':
      return value !== false && value !== 'false'
    default:
      return false
  }
}

// Match the gateway's default body limit. Preserve the exact signed bytes for MPP.
const maxBytes = 10 * 1024 * 1024

export async function checkPlaygroundInference(req: Request): Promise<Request | Response> {
  const unavailable = () => error(409, 'The playground cannot provide the requested privacy mode.')
  if (
    requiresVerifiedInference() ||
    Array.from(new URL(req.url).searchParams).some(unsupportedPrivacy)
  ) {
    return unavailable()
  }
  if (
    req.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json' ||
    req.headers.has('content-encoding')
  ) {
    return error(415, 'Send uncompressed JSON.')
  }
  if (!req.body) return error(400, 'Missing JSON body.')
  const reader = req.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  try {
    for (;;) {
      const {value, done} = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > maxBytes) {
        await reader.cancel()
        return error(413, 'Request exceeds the 10 MiB playground limit.')
      }
      chunks.push(value)
    }
    const bytes = Buffer.concat(chunks, size)
    const body: unknown = JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(bytes))
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return error(400, 'Expected a JSON object.')
    }
    if (Object.entries(body).some(unsupportedPrivacy)) return unavailable()
    if ('messages' in body && Array.isArray(body.messages)) {
      for (const message of body.messages) {
        if (!Array.isArray(message?.content)) continue
        for (const part of message.content) {
          if (part?.type !== 'text' && part?.type !== 'image_url') {
            return error(415, 'Only text and image message parts are supported.')
          }
        }
      }
    }
    return new Request(req, {body: bytes})
  } catch {
    return error(400, 'Invalid JSON request.')
  } finally {
    reader.releaseLock()
  }
}
