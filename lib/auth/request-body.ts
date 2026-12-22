const MAX_BYTES = 64 * 1024
const TOO_LARGE = {error: 'Request body too large', errorCode: 'body_too_large'}

// The sign-in routes need no session and bypass the middleware, so they must not hold a body of any
// size in memory. Returns the parsed JSON, null for invalid JSON, or a finished 413 response.
export async function readSignInBody(request: Request): Promise<any> {
  const reader = request.body?.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  while (reader) {
    const {value, done} = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > MAX_BYTES) {
      await reader.cancel()
      return Response.json(TOO_LARGE, {status: 413, headers: {'Cache-Control': 'no-store'}})
    }
    chunks.push(value)
  }
  try {
    return JSON.parse(new TextDecoder().decode(Buffer.concat(chunks)))
  } catch {
    return null
  }
}
