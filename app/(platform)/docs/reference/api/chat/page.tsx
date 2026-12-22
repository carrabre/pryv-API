import {BulletList} from '@/components/platform/bullet-list'

const streamingSnippet = `export async function streamChatCompletion(
  apiBaseUrl: string,
  apiKey: string,
  req: any,
  onDelta: (text: string) => void
) {
  const res = await fetch(\`\${apiBaseUrl}/v1/chat/completions\`, {
    method: 'POST',
    headers: {
      Authorization: \`Bearer \${apiKey}\`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ ...req, stream: true })
  })

  if (!res.ok || !res.body) {
    const text = await res.text()
    throw new Error(\`stream failed: \${res.status} \${text}\`)
  }

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })

    const frames = buffer.split('\\n\\n')
    buffer = frames.pop() || ''

    for (const frame of frames) {
      const line = frame.trim()
      if (!line.startsWith('data:')) continue
      const data = line.slice('data:'.length).trim()
      if (data === '[DONE]') return
      const evt = JSON.parse(data)
      // A failure after the first byte arrives here, with status 200.
      if (evt?.error) throw new Error(\`stream failed: \${evt.error.code}\`)
      const delta = evt?.choices?.[0]?.delta?.content
      if (typeof delta === 'string' && delta) onDelta(delta)
    }
  }
  throw new Error('stream ended before [DONE]')
}`

const chatParams = [
  {field: 'model', type: 'string', required: 'yes', detail: 'Model id from GET /v1/models.'},
  {
    field: 'messages',
    type: 'array',
    required: 'yes',
    detail:
      'OpenAI-style messages. The last one must contain text, at most 4,000 characters. Earlier ones, system messages included, are redacted and sent as context.',
  },
  {
    field: 'previewReceipt',
    type: 'string',
    required: 'policy',
    detail:
      'Exact preview.previewReceipt from an approved, billed preview, valid for 10 minutes. Strict deployments require it. Invalid or expired receipts are rejected on all deployments.',
  },
  {field: 'stream', type: 'boolean', required: 'no', detail: 'When true, returns SSE stream.'},
  {
    field: 'max_tokens',
    type: 'number',
    required: 'no',
    detail: 'Used for rate-limit estimation only. It does not shorten the answer.',
  },
  {
    field: 'reasoning',
    type: 'object',
    required: 'no',
    detail: '{ effort }, one of the efforts listed for the model in the model catalog.',
  },
  {
    field: 'tools',
    type: 'array',
    required: 'no',
    detail: '["web_search"] is the only tool. Function definitions are not supported.',
  },
  {
    field: 'urls',
    type: 'array',
    required: 'no',
    detail:
      'Links that Gemini models may open. Other models ignore them. Links that redaction hides or that contain a hidden value are left out, so with the default types a link that also stands in a message is not opened.',
  },
  {field: 'pdfs', type: 'array', required: 'no', detail: 'PDFs as { base64, file_name }.'},
  {
    field: 'privacyMode',
    type: 'string',
    required: 'no',
    detail:
      'Omit for compatibility or use confidential_compute. The playground cannot verify enclave execution.',
  },
  {
    field: 'piiEntities',
    type: 'array',
    required: 'no',
    detail:
      'Types to redact. The list replaces the defaults: to add a type, send all default types plus the new one. Unknown names return 400.',
  },
  {
    field: 'piiConfig',
    type: 'object',
    required: 'no',
    detail: 'Redaction tuning. The privacy reference lists the fields.',
  },
]

const chatNotes = [
  'messages[].content can be a string or an array of parts (type: "text" or "image_url").',
  'Use pii_entities or pii_config as aliases. Requests to skip PII redaction are rejected.',
  'Answers contain the original values again, streamed or not. A placeholder inside a link or image address stays a placeholder, so that an answer cannot carry private values to another site.',
  'Other OpenAI parameters, such as temperature, top_p, stop, response_format or seed, are ignored without an error.',
  'The usage numbers of an answer can be null. The ledger shows what each request cost, and the optional header X-Request-Id is echoed there for correlation.',
]

const chatLimits = [
  'Last message: 4,000 characters. Earlier messages: 1,000,000 characters together.',
  'Images: 5 per request as data: URLs, up to 1.5 MiB (1,572,864 bytes) and 40 megapixels each. PNG, JPEG, WebP, GIF, BMP and TIFF are accepted.',
  'PDFs: 3 per request, 20 pages each, 35 MiB together. 15 MiB per file for Gemini models, 32 MiB for Claude models.',
  'urls: 20 per request, up to 2,048 characters each.',
  'Tables: only POST /v1/pii/redact reads csvs. Paste a table into the message to send it to a model.',
  'Per key: 60 requests and 100,000 tokens a minute unless you set other limits.',
]

type ParamRow = {
  field: string
  type: string
  required: string
  detail: string
}

function ParamTable({items}: {items: ParamRow[]}) {
  return (
    <div className='d-param-table'>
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

export default function ApiChatReferencePage() {
  return (
    <div className='d-page-wrap'>
      <header className='d-page-header'>
        <div className='d-header-links'>
          <a href='/docs/reference/api' className='p-link-secondary'>
            Back to API map
          </a>
          <a href='/models' className='p-link-secondary'>
            Model catalog
          </a>
        </div>
        <p className='d-page-eyebrow'>API chat</p>
        <h1 className='mt-3 d-page-title'>Chat parameters and streaming SSE handling.</h1>
        <p className='d-lead'>
          OpenAI-style chat completions with web search, PDFs and PII controls. Only the fields
          below are supported.
        </p>
      </header>

      <section className='cv-auto grid gap-6 lg:grid-cols-[1.2fr_0.8fr]'>
        <div className='d-panel-lg'>
          <p className='d-kicker'>Chat completions</p>
          <h2 className='d-h2'>POST /v1/chat/completions</h2>
          <ParamTable items={chatParams} />
          <BulletList items={chatNotes} className='mt-4 space-y-2 text-xs text-muted-foreground' />
        </div>
        <div className='d-panel-lg'>
          <p className='d-kicker'>Streaming SSE</p>
          <p className='d-muted-sm'>
            Set stream: true to receive text/event-stream chunks. Streaming ends with [DONE]. If the
            provider fails or the credits run out, a stream keeps its status 200: an event with an
            error object arrives, then [DONE]. Treat that answer as incomplete.
          </p>
          <pre className='mt-4 d-muted-pre'>
            <code>{streamingSnippet}</code>
          </pre>
        </div>
      </section>

      <section className='d-panel-lg'>
        <p className='d-kicker'>Limits</p>
        <BulletList items={chatLimits} />
      </section>
    </div>
  )
}
