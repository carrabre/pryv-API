import {CodeBlock} from '@/components/platform/code-block'
import {getApiBaseUrl} from '@/lib/platform/api-client'

const apiBaseUrl = getApiBaseUrl() || 'https://api.example.com'

const chatParams = [
  {field: 'model', type: 'string', required: 'yes', detail: 'Model id from GET /mpp/v1/models.'},
  {
    field: 'messages',
    type: 'array',
    required: 'yes',
    detail: 'OpenAI-style messages. The last one must contain text, at most 4,000 characters.',
  },
  {
    field: 'previewReceipt',
    type: 'string',
    required: 'policy',
    detail:
      'Exact preview.previewReceipt from an approved, billed preview, valid for 10 minutes. Strict deployments require it. Invalid or expired receipts are rejected on all deployments.',
  },
  {field: 'stream', type: 'boolean', required: 'yes', detail: 'Must be true on MPP chat.'},
  {field: 'tools', type: 'array', required: 'no', detail: 'Only ["web_search"].'},
  {
    field: 'urls',
    type: 'array',
    required: 'no',
    detail:
      'Links that Gemini models may open. Other models ignore them, and links that redaction hides are left out.',
  },
  {field: 'pdfs', type: 'array', required: 'no', detail: 'PDFs as { base64, file_name }.'},
  {
    field: 'piiEntities',
    type: 'array',
    required: 'no',
    detail:
      'Replaces the default types: every type you leave out is sent as written. Unknown names return 400. Alias: pii_entities.',
  },
] as const

const keyParams = [
  {
    field: 'usdAmount',
    type: 'number',
    required: 'yes',
    detail: 'Purchase amount in USD, at least 1.',
  },
  {field: 'name', type: 'string', required: 'no', detail: 'Display name for the new Pryv key.'},
  {
    field: 'rateLimitRpm',
    type: 'number',
    required: 'no',
    detail:
      'Requests per minute. Default 60, normally lowered to 300 at most. Alias: rate_limit_rpm.',
  },
  {
    field: 'rateLimitTpm',
    type: 'number',
    required: 'no',
    detail:
      'Tokens per minute, at least 1,000. Default 100,000, normally lowered to 1,000,000 at most. Alias: rate_limit_tpm.',
  },
  {
    field: 'dailySpendLimitUsd',
    type: 'number',
    required: 'no',
    detail: 'Daily spend cap in USD, above 0. Omit for no cap. Alias: daily_spend_limit_usd.',
  },
  {
    field: 'expiresInDays',
    type: 'number',
    required: 'no',
    detail: 'Whole days until the key expires, at least 1. Alias: expires_in_days.',
  },
] as const

const sseEvents = [
  {
    event: 'message',
    detail: 'OpenAI-style chat.completion.chunk payloads plus the terminal [DONE] marker.',
  },
  {
    event: 'payment-need-voucher',
    detail: 'Sent when the current channel needs a larger cumulative voucher to continue.',
  },
  {
    event: 'pryv.usage',
    detail: 'Final token counts, input/output microusd, and total_microusd.',
  },
  {
    event: 'payment-receipt',
    detail: 'Final Tempo receipt with channel id, accepted cumulative amount, and spend.',
  },
] as const

const oneShotSnippet = `// Without a payment credential both calls answer 402 with a challenge.
// An MPP client pays and repeats them.
const preview = await fetch('${apiBaseUrl}/mpp/v1/pii/preview', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    model: 'gpt-6.2-sol',
    messages: [{ role: 'user', content: 'Email me at test@example.com' }]
  })
}).then((r) => r.json())

const keyPurchase = await fetch('${apiBaseUrl}/mpp/api/v1/keys', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    usdAmount: 5,
    name: 'MPP Key',
    rateLimitRpm: 120,
    rateLimitTpm: 200000
  })
}).then((r) => r.json())`

const chatBodySnippet = `{
  "model": "gpt-6.2-sol",
  "stream": true,
  "messages": [
    {
      "role": "user",
      "content": [
        { "type": "text", "text": "Summarize this file." },
        {
          "type": "image_url",
          "image_url": {
            "url": "data:image/png;base64,<base64-image>",
            "detail": "high"
          }
        }
      ]
    }
  ],
  "tools": ["web_search"],
  "pdfs": [{ "base64": "<base64-pdf>", "file_name": "report.pdf" }]
}`

const bearerSnippet = `curl ${apiBaseUrl}/v1/chat/completions \\
  -H "Authorization: Bearer $PRYV_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "gpt-6.2-sol",
    "messages": [{ "role": "user", "content": "Hello Pryv" }],
    "stream": false
  }'`

type ParamRow = {
  field: string
  type: string
  required: string
  detail: string
}

function ParamTable({items}: {items: readonly ParamRow[]}) {
  return (
    <div className='d-param-table d-param-wide'>
      <div>
        <span>Field</span>
        <span>Type</span>
        <span>Req</span>
        <span>Notes</span>
      </div>
      {items.map((item) => (
        <div key={item.field}>
          <span className='d-mono'>{item.field}</span>
          <span>{item.type}</span>
          <span>{item.required}</span>
          <span>{item.detail}</span>
        </div>
      ))}
    </div>
  )
}

export default function MppChatReferencePage() {
  return (
    <div className='d-page-wrap'>
      <header className='d-page-header'>
        <div className='d-header-links'>
          <a href='/docs/mpp/reference' className='p-link-secondary'>
            Back to MPP reference
          </a>
          <a href='/docs/mpp' className='p-link-secondary'>
            MPP guide
          </a>
        </div>
        <p className='d-page-eyebrow'>MPP requests</p>
        <h1 className='mt-3 d-page-title'>Chat, key purchase, and SSE response shapes.</h1>
        <p className='d-lead'>
          The current MPP chat route is streaming-only and compatible with Pryv&apos;s extended chat
          payload surface.
        </p>
      </header>

      <section className='d-even-section'>
        <div className='d-panel-lg'>
          <p className='d-kicker'>Chat request shape</p>
          <h2 className='d-h2'>POST /mpp/v1/chat/completions</h2>
          <ParamTable items={chatParams} />
          <div className='mt-5 d-inline-note'>
            Leave <span className='d-mono'>piiEntities</span> out to keep the default types.
            Requests to bypass redaction are rejected. The limits and errors of{' '}
            <a href='/docs/reference/api/chat' className='underline'>
              /v1/chat/completions
            </a>{' '}
            apply. If the stream fails, an event with an error object arrives.
          </div>
        </div>
        <CodeBlock code={chatBodySnippet} label='Example MPP chat body' />
      </section>

      <section className='d-even-section'>
        <div className='d-panel-lg'>
          <p className='d-kicker'>Key purchase body</p>
          <h2 className='d-h2'>POST /mpp/api/v1/keys</h2>
          <ParamTable items={keyParams} />
          <div className='mt-5 d-inline-note'>
            Current default bounds are <span className='d-mono'>API_CREDIT_MIN_USD=1.00</span> and{' '}
            <span className='d-mono'>API_CREDIT_MAX_USD=1000000.00</span> when not overridden. Check
            every field before you pay: the gateway takes the payment before the service checks the
            limits and the expiry.
          </div>
        </div>
        <div className='grid gap-6'>
          <div className='d-panel'>
            <p className='d-kicker'>SSE events</p>
            <div className='d-muted-stack'>
              {sseEvents.map((item) => (
                <div key={item.event} className='d-inset'>
                  <p className='d-mono-xs'>{item.event}</p>
                  <p className='d-detail-muted'>{item.detail}</p>
                </div>
              ))}
            </div>
          </div>
          <div className='d-panel'>
            <p className='d-kicker'>Bearer bridge</p>
            <p className='mt-3 text-sm text-muted-foreground'>
              After MPP key purchase returns <span className='d-mono'>pryv_...</span>, use the
              regular Pryv API on <span className='d-mono'>/v1/*</span>.
            </p>
            <pre className='mt-4 d-muted-pre'>
              <code>{bearerSnippet}</code>
            </pre>
          </div>
        </div>
      </section>

      <section className='d-even-section'>
        <p className='d-detail-muted'>
          Preview and chat use separate payments. Inspect each 402 challenge and approve each charge
          explicitly. The dashboard never pays or retries automatically. Use the same payer
          principal for both requests. Review the returned model, reasoning and content, then
          include preview.previewReceipt as previewReceipt in the unchanged chat body before
          authorizing the chat payment. Never log receipts.
        </p>
        <CodeBlock code={oneShotSnippet} label='One-shot preview and key purchase' />
        <div className='d-panel-lg'>
          <p className='d-kicker'>Session smoke</p>
          <p className='d-muted-sm'>
            The repo includes <span className='d-mono'>mpp-gateway/scripts/session-smoke.mjs</span>{' '}
            for a working Tempo session test.
          </p>
        </div>
      </section>
    </div>
  )
}
