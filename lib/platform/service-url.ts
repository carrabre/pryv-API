// The development server and local fixtures use HTTP on loopback.
export function isLocalHttp(url: URL) {
  return (
    process.env.NODE_ENV !== 'production' &&
    url.protocol === 'http:' &&
    ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  )
}

export function serviceBaseUrl(raw?: string | null) {
  if (!raw?.trim()) return null
  const url = new URL(raw.trim())
  if (url.username || url.password || (url.protocol !== 'https:' && !isLocalHttp(url))) {
    throw new Error('An HTTPS service URL without embedded credentials is required')
  }
  url.hash = ''
  url.search = ''
  return url.toString().replace(/\/+$/, '')
}
