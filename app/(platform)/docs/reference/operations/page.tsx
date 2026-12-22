import {BulletList} from '@/components/platform/bullet-list'

const errorEnvelopeSnippet = `{
  "error": {
    "message": "Missing or invalid API key",
    "type": "authentication_error",
    "code": "invalid_api_key",
    "details": { "optional": "context" }
  }
}`

const rateLimitSnippet = `export function parseRetryAfterSeconds(res: Response): number | null {
  const ra = res.headers.get('Retry-After')
  if (!ra) return null
  const n = Number(ra)
  return Number.isFinite(n) ? n : null
}`

const errorCodes = [
  {
    code: '400',
    detail:
      'invalid_model, invalid_params, UNSUPPORTED_PII_ENTITY (details.unsupported lists the names), INVALID_REDACTION_THRESHOLD, INVALID_PDF_REDACTION_CONFIG, UNSUPPORTED_IMAGE_TYPE, TOO_MANY_IMAGES, TOO_MANY_PDFS, PDF_TOO_MANY_PAGES. A body that is not JSON returns invalid_model.',
  },
  {
    code: '401',
    detail:
      'missing_api_key, invalid_api_key, inactive_api_key (revoked), api_key_expired, missing_wallet_auth.',
  },
  {code: '402', detail: 'insufficient_credits - prompt user to add credits.'},
  {
    code: '403',
    detail:
      'model_not_allowed, WALLET_AUTH_REQUIRED (an API key outside /v1/*), and the wallet codes below.',
  },
  {
    code: '409',
    detail: 'preview_required: the preview receipt is missing, expired or for another request.',
  },
  {
    code: '413',
    detail: 'IMAGE_TOO_LARGE, PDF_TOO_LARGE, PDFS_TOO_LARGE, CSV_TOO_LARGE, REQUEST_TOO_LARGE.',
  },
  {
    code: '429',
    detail:
      'rate_limit_exceeded_rpm or rate_limit_exceeded_tpm: respect Retry-After. daily_spend_limit_exceeded: no Retry-After, wait for 00:00 UTC or use a key with a higher cap. rate_limited: too many unknown keys.',
  },
  {
    code: '500',
    detail:
      'internal_error, billing_error, or a failed redaction such as PII_TEXT_REDACTION_FAILED, IMAGE_REDACTION_FAILED or PDF_REDACTION_FAILED. After a failed redaction nothing was sent to a provider and nothing was charged.',
  },
  {
    code: '502',
    detail:
      'upstream_error: the model provider failed. details.providerStatus has its status code, if any. The input was charged, so ask before you retry.',
  },
  {
    code: '503',
    detail:
      'PII_REDACTION_TIMEOUT, IMAGE_REDACTION_TIMEOUT, PDF_REDACTION_TIMEOUT, storage_unavailable, SERVER_BUSY. Nothing was sent to a provider. Retry with backoff.',
  },
]

const walletErrorCodes = [
  'ACTION_MISMATCH',
  'KEY_ID_MISMATCH',
  'INVALID_MESSAGE',
  'INVALID_NONCE',
  'MISSING_NONCE_OR_TS',
  'INVALID_TS',
  'TS_EXPIRED',
  'NONCE_REPLAY',
  'SIGNATURE_INVALID',
  'RATE_LIMITED (429)',
  'NONCE_STORE_UNAVAILABLE (503)',
  'SIGNATURE_VERIFY_ERROR (503)',
]

const rateLimitHeaders = [
  'X-RateLimit-Limit-RPM',
  'X-RateLimit-Remaining-RPM',
  'X-RateLimit-Reset-RPM',
  'X-RateLimit-Limit-TPM',
  'X-RateLimit-Remaining-TPM',
  'X-RateLimit-Reset-TPM',
  'Retry-After',
]

const securityNotes = [
  'API key is shown once and cannot be recovered.',
  'Never commit keys; avoid localStorage by default.',
  'Frontend never asserts entitlement; backend is source of truth.',
  'API keys work on /v1/* only. Whoever has a key can spend your credits, so treat it like a password.',
  'Key list, balance and ledger accept only GET, with the wallet signature in the URL. A signature works once, but keep these URLs out of logs.',
]

const cachingNotes = [
  'Cache GET /v1/models for hours.',
  'Cache keys and balance for 5 to 15 seconds with manual refresh.',
]

const retryNotes = [
  'Retry idempotent GETs with exponential backoff.',
  'Do not auto-retry key creation or checkout creation without user action.',
  'Do not auto-retry a 502 or a broken stream: each attempt is charged.',
]

export default function OperationsReferencePage() {
  return (
    <div className='mx-auto max-w-6xl space-y-10'>
      <header className='d-page-header'>
        <div className='d-header-links'>
          <a href='/docs/reference' className='p-link-secondary'>
            Back to reference
          </a>
          <a href='/usage' className='p-link-secondary'>
            Usage
          </a>
          <a href='/billing' className='p-link-secondary'>
            Billing
          </a>
        </div>
        <p className='d-page-eyebrow'>Operations reference</p>
        <h1 className='mt-3 d-page-title'>Errors, limits, retries, and security notes.</h1>
        <p className='d-lead'>
          Use this page for production handling around auth failures, insufficient credits, rate
          limits, and key safety.
        </p>
      </header>

      <section className='cv-auto grid gap-6 lg:grid-cols-[1.1fr_0.9fr]'>
        <div className='d-panel-lg'>
          <p className='d-kicker'>Error handling</p>
          <h2 className='d-h2'>Handle auth, credits, and limits</h2>
          <div className='mt-5 space-y-3 text-sm text-muted-foreground'>
            {errorCodes.map((item) => (
              <div key={item.code} className='doc-info-row'>
                <span className='doc-warning-badge'>{item.code}</span>
                <span>{item.detail}</span>
              </div>
            ))}
          </div>
          <div className='mt-6 rounded-md border border-border bg-background px-4 py-3'>
            <p className='d-kicker'>Error envelope of /v1/*</p>
            <pre className='mt-2 overflow-x-auto text-xs text-foreground font-mono'>
              <code>{errorEnvelopeSnippet}</code>
            </pre>
          </div>
          <p className='mt-4 text-xs text-muted-foreground'>
            Key and billing routes and size limits also answer with{' '}
            <span className='d-mono'>{'{"error": "text", "code": "..."}'}</span>, sometimes without
            a code. Unknown paths answer with HTML. A stream that has started keeps status 200: the
            error object arrives as a data: event, then [DONE].
          </p>
          <p className='mt-4 text-xs text-muted-foreground'>
            Wallet error codes: {walletErrorCodes.join(', ')}.
          </p>
        </div>
        <div className='d-panel-lg'>
          <p className='d-kicker'>Rate limits</p>
          <p className='d-muted-sm'>
            Successful /v1/* responses and rate-limit errors include these headers, and rate-limit
            errors also Retry-After. Browsers hide them from pages on another origin, so read them
            on a server.
          </p>
          <div className='mt-4 d-inline-note'>
            <ul className='space-y-1'>
              {rateLimitHeaders.map((header) => (
                <li key={header}>{header}</li>
              ))}
            </ul>
          </div>
          <pre className='mt-4 d-muted-pre'>
            <code>{rateLimitSnippet}</code>
          </pre>
        </div>
      </section>

      <section className='d-even-section'>
        <div className='d-panel'>
          <p className='d-kicker'>Security</p>
          <BulletList items={securityNotes} />
        </div>
        <div className='d-panel'>
          <p className='d-kicker'>Operations</p>
          <p className='mt-3 text-sm text-muted-foreground'>Caching</p>
          <BulletList
            items={cachingNotes}
            className='mt-2 space-y-2 text-sm text-muted-foreground'
          />
          <p className='mt-4 text-sm text-muted-foreground'>Retries</p>
          <BulletList items={retryNotes} className='mt-2 space-y-2 text-sm text-muted-foreground' />
        </div>
      </section>
    </div>
  )
}
