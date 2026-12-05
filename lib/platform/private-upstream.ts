import {serviceBaseUrl} from './service-url'

export type PrivateUpstream = {baseUrl: string; pin?: string}

// Pick the URL and its independently configured key together, including on fallback.
export function privateUpstream(service: 'api' | 'mpp' | 'subscription'): PrivateUpstream | null {
  if (service !== 'api') {
    const [raw, pin] =
      service === 'mpp'
        ? [process.env.PRIVATE_MPP_API_BASE_URL, process.env.PRIVATE_MPP_TLS_SPKI_PIN]
        : [process.env.PRIVATE_TEE_ENCLAVE_URL, process.env.PRIVATE_TEE_TLS_SPKI_PIN]
    const baseUrl = serviceBaseUrl(raw)
    if (baseUrl) return {baseUrl, pin}
    if (pin !== undefined) throw new Error('A pinned service requires its own upstream URL')
  }
  const baseUrl = serviceBaseUrl(process.env.PRIVATE_API_BASE_URL)
  return baseUrl ? {baseUrl, pin: process.env.PRIVATE_API_TLS_SPKI_PIN} : null
}
