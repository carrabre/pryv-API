import {BulletList} from '@/components/platform/bullet-list'
import {CodeBlock} from '@/components/platform/code-block'
import {PiiEntityLists} from '@/components/platform/pii-entity-lists'
import {getApiBaseUrl} from '@/lib/platform/api-client'
import {PREVIEW_FEE} from '@/lib/platform/pricing'

const apiBaseUrl = getApiBaseUrl() || 'https://api.example.com'

const previewSnippet = `export async function piiPreview(
  apiBaseUrl: string,
  apiKey: string,
  req: any
) {
  const res = await fetch(\`\${apiBaseUrl}/v1/pii/preview\`, {
    method: 'POST',
    headers: {
      Authorization: \`Bearer \${apiKey}\`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(req)
  })
  if (!res.ok) throw new Error(\`preview failed: \${res.status} \${await res.text()}\`)
  return res.json()
}`

const redactSnippet = `curl ${apiBaseUrl}/v1/pii/redact \\
  -H "Authorization: Bearer $PRYV_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "text": "Call Ann Lee at +1 202 555 0102",
    "csvs": [{ "text": "name,ssn\\nAnn Lee,536-22-1234", "fileName": "staff.csv" }],
    "includePiiParameters": true
  }'`

const listModelsSnippet = `curl ${apiBaseUrl}/v1/models \\
  -H "Authorization: Bearer $PRYV_API_KEY"`

const hybridSnippet = `curl --proto '=https' --tlsv1.3 --tls-max 1.3 --curves X25519MLKEM768 \\
  "$PRYV_API_ORIGIN/v1/models" -H "Authorization: Bearer $PRYV_API_KEY"`

const piiExamples = [
  {
    title: 'Use the defaults',
    detail:
      'Leave piiEntities out. This covers names, contact data, IDs, payment data, links and credentials.',
  },
  {
    title: 'Add a type',
    detail:
      'piiEntities: [...defaultTypes, "ORGANIZATION"]. The list replaces the defaults, so ["ORGANIZATION"] alone would send names, cards and passwords as written.',
  },
  {
    title: 'Let Gemini open a link from the message',
    detail:
      'Send all default types except URL, and the link in urls. Links in the messages then reach the provider as written.',
  },
  {
    title: 'Find more faces',
    detail: 'piiConfig.image.faces = { detectionStrength: 1 }',
  },
]

const piiConfigFields = [
  'image.scoreThreshold, pdf.scoreThreshold: from 0 to 1, lower is stricter. Above 0.5 counts as 0.5. Outside 0 to 1 returns 400.',
  'image.faces.detectionStrength: from 0 to 1. Higher finds more faces, and more false ones.',
  'image.faces.blur: false leaves faces visible. Every face that is found is otherwise filled with one colour, so blurStrength has no effect.',
  'pdf.maxPages: lowers the limit of 20 pages.',
  'text.engine: "model" needs an optional package on the server. Without it the request fails with 500. text.scoreThreshold applies to that engine only.',
  'jsonMode.enabled: true keeps the structure of a JSON prompt. Its labels, such as [NAME], cannot be restored in the answer.',
]

const missedItems = [
  'Text: plan with about one value in 30 staying visible. In 170 informal prompts in 23 languages that were written after the detector was finished, 382 of 395 values (96.7%) were hidden, and 11 prompts still showed part of a value. A server without the local text models hides far less: 278 (70.4%). textDetector in the capabilities names what a server uses.',
  'Often missed: staff numbers and other codes of one organization, dates without a year, names that are also ordinary words, names inside file names, and details that identify someone only through their meaning.',
  'Pictures and PDFs: on 37 made-up pages in 12 languages with other scripts than Latin, all 234 values were covered, and on 29 pages in 15 languages with Latin letters 218 of 219. On 202 real photographs, 74% of the printed words that a person can read were read and searched, 13% were not certain and therefore covered, and 13% passed without either. For handwriting it was 48%, 41% and 11%.',
  'Writing that cannot be read for certain is covered, and so are scripts without a reader, such as Hebrew or Bengali. Send handwritten pages as typed text if you want an answer about them.',
  'Faces: small, masked or turned-away faces can be missed. PDF417, Aztec and Data Matrix codes stay scannable.',
  'Tables: 6 of 1,111 private cells in 13 synthetic tables stayed visible.',
  'Too much is hidden as well: 8 of 80 harmless prompts were changed, mostly a place or a nationality.',
]

const redactNotes = [
  'Send at least one of text, images ({ url, detail }), pdfs ({ base64, fileName }) and csvs ({ text, fileName }), plus piiEntities and piiConfig if you need them.',
  'redacted holds the results as text, images, pdfs and csvs. Pictures come back as PNG or JPEG, PDFs as pages of pictures without a text layer, and tables keep their rows, columns and delimiter.',
  'The original values are returned as piiParameters only if includePiiParameters is true. Never log them.',
  'Limits: 4,000 characters of text, 5 images, 3 PDFs, and 5 tables with 200,000 characters together. The sizes of the chat reference apply. A table that is too large returns 413 CSV_TOO_LARGE.',
]

export default function ApiPrivacyReferencePage() {
  return (
    <div className='d-page-wrap'>
      <header className='d-page-header'>
        <div className='d-header-links'>
          <a href='/docs/reference/api' className='p-link-secondary'>
            Back to API map
          </a>
          <a href='/api-keys' className='p-link-secondary'>
            API keys
          </a>
        </div>
        <p className='d-page-eyebrow'>API privacy</p>
        <h1 className='mt-3 d-page-title'>PII controls, preview, redaction and model lookup.</h1>
        <p className='d-lead'>
          What is redacted by default, what redaction misses, how to tune it, and the two paid
          routes that never call a model.
        </p>
      </header>

      <section className='d-panel-lg'>
        <p className='d-kicker'>Redacted types</p>
        <h2 className='d-h2'>What is replaced before a model provider sees it</h2>
        <PiiEntityLists />
      </section>

      <section className='d-panel-lg'>
        <p className='d-kicker'>What redaction misses</p>
        <h2 className='d-h2'>Redaction is a filter, not a guarantee.</h2>
        <p className='mt-3 text-sm text-muted-foreground'>
          Measured with the default settings in December 2026 on made-up prompts and pictures. Real
          ones are less tidy, so expect more misses. Use the preview and read it before you send
          anything sensitive.
        </p>
        <BulletList items={missedItems} />
      </section>

      <section className='d-even-section'>
        <div className='d-panel-lg'>
          <p className='d-kicker'>PII controls</p>
          <h2 className='d-h2'>Privacy tuning</h2>
          <div className='mt-5 grid gap-4'>
            {piiExamples.map((example) => (
              <div key={example.title} className='d-inset'>
                <p className='text-sm font-semibold text-foreground'>{example.title}</p>
                <p className='d-detail-muted'>{example.detail}</p>
              </div>
            ))}
          </div>
          <div className='mt-5 d-inline-note'>
            <p className='d-strong-label'>PII config fields (camelCase or snake_case)</p>
            <ul className='mt-2 space-y-2'>
              {piiConfigFields.map((field) => (
                <li key={field}>{field}</li>
              ))}
            </ul>
          </div>
          <p className='mt-4 text-xs text-muted-foreground'>
            You can also use pii_entities and pii_config. The service rejects requests to skip
            redaction.
          </p>
          <p className='mt-4 text-sm text-muted-foreground'>
            A preview costs {PREVIEW_FEE}. The chat is billed separately, and a failed preview is
            free. Review the returned provider, modelId, reasoning, context, urls and
            contentForModel before approving. Copy the exact value of preview.previewReceipt to the
            top-level previewReceipt field in your chat request within 10 minutes. Keep the same API
            key, model, messages, reasoning, attachments, tools and privacy settings. Never log the
            receipt or the PII map. If the service returns 409 preview_required, ask before
            purchasing another preview.
          </p>
        </div>
        <CodeBlock code={previewSnippet} label='POST /v1/pii/preview' />
      </section>

      <section className='d-even-section'>
        <div className='d-panel-lg'>
          <p className='d-kicker'>Redact without a model</p>
          <h2 className='d-h2'>POST /v1/pii/redact</h2>
          <p className='mt-3 text-sm text-muted-foreground'>
            Returns redacted text, pictures, PDFs and tables and calls no model provider. It costs{' '}
            {PREVIEW_FEE} per successful request.
          </p>
          <BulletList items={redactNotes} />
        </div>
        <CodeBlock code={redactSnippet} label='Redact text and a table' />
      </section>

      <section className='d-even-section'>
        <div className='d-panel-lg'>
          <h2 className='d-h2'>Require hybrid TLS on a direct API call</h2>
          <p className='d-detail-muted'>
            Set PRYV_API_ORIGIN to the trusted HTTPS origin. With an OpenSSL 3.5+ build of curl,
            this request requires X25519MLKEM768. The API or MPP gateway terminating TLS can read
            the request. Browser bearer calls use the browser’s TLS policy. Enclave verification
            requires a separate attested client and endpoint.
          </p>
        </div>
        <CodeBlock code={hybridSnippet} label='Hybrid TLS 1.3 · direct client' />
      </section>

      <section className='doc-third-section'>
        <div className='d-panel'>
          <p className='d-kicker'>Models</p>
          <p className='mt-3 text-sm text-muted-foreground'>
            GET /v1/models returns the models available to your API key. Cache for hours.
          </p>
          <a href='/models' className='doc-action-brand-tight'>
            Open model catalog
          </a>
        </div>
        <CodeBlock code={listModelsSnippet} label='List models' />
        <div className='d-panel'>
          <p className='d-kicker'>Pricing and credits</p>
          <p className='mt-3 text-sm text-muted-foreground'>
            A preview or a redaction costs {PREVIEW_FEE}. No endpoint returns model prices. The
            ledger on the billing page shows the charge of every request.
          </p>
          <div className='mt-4 d-inline-note'>Balance is stored in microusd (1e-6 USD).</div>
        </div>
      </section>
    </div>
  )
}
