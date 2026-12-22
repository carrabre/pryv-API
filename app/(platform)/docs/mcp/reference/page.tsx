import {BulletList} from '@/components/platform/bullet-list'
import {CodeBlock} from '@/components/platform/code-block'
import {PageHeader} from '@/components/platform/page-header'
import {PiiEntityLists} from '@/components/platform/pii-entity-lists'
import {additionalPiiEntities, defaultPiiEntities} from '@/lib/platform/pii-entities'

export const metadata = {
  title: 'Pryv MCP reference',
  description: 'Pryv MCP resources, tools, PII controls, and OAuth troubleshooting.',
}

const mcpUrl = process.env.NEXT_PUBLIC_MCP_URL || 'https://mcp.example.com/mcp'

const probeSnippet = `curl -i ${mcpUrl}`

const piiSnippet = `{
  "model": "gpt-6.2-sol",
  "messages": [
    {
      "role": "user",
      "content": "Contact me at user@example.com or +1 202 555 0102"
    }
  ]
}`

const resourceRows = [
  {
    name: 'pryv://models',
    detail: 'Lists the Pryv model registry exposed through the MCP sidecar.',
  },
  {
    name: 'pryv://capabilities',
    detail: 'Describes supported chat, PII, and capability metadata for the MCP surface.',
  },
]

const toolRows = [
  {
    name: 'chat.run',
    detail:
      'Runs a Pryv chat completion. Standard calls return final structured output, and task mode is optional when the client supports it.',
  },
  {
    name: 'pii.preview',
    detail: 'Builds a Pryv PII-redaction preview without sending the prompt to the model provider.',
  },
  {
    name: 'agent.command',
    detail:
      'Sends an instruction, and the files you attach, to a model as a coding task: plan, write_code, review_code, explain_code, generate_patch or debug. Both are redacted first. There is no preview, and deployments that require one refuse it.',
  },
  {
    name: 'account.status',
    detail:
      'Returns current Pryv subscription status and access information for the signed-in user.',
  },
]

const piiControlRows = [
  {
    name: 'piiEntities',
    detail:
      'The types to redact. Leave it out to use the default list. Your own list replaces it, so naming two types switches all others off.',
  },
  {
    name: 'piiConfig',
    detail: 'Advanced tuning of jsonMode, image and pdf redaction. See the API privacy reference.',
  },
]

const troubleshootingItems = [
  'A 401 response from /mcp before login is expected. It means the server is healthy and asking the client to start OAuth.',
  'Pryv API keys are for the Bearer-authenticated /v1/* API. They do not authenticate MCP requests.',
  'If OAuth succeeds but tool calls return subscription_required or 403, confirm the signed-in wallet still has an active Pryv subscription.',
  'If your client requires a fixed callback listener, set mcp_oauth_callback_port and, when needed, mcp_oauth_callback_url.',
]

function InfoRows({items}: {items: readonly {name: string; detail: string}[]}) {
  return (
    <div className='d-muted-stack'>
      {items.map((row) => (
        <div key={row.name} className='d-inset'>
          <p className='d-mono-xs'>{row.name}</p>
          <p className='d-detail-muted'>{row.detail}</p>
        </div>
      ))}
    </div>
  )
}

export default function PryvMcpReferencePage() {
  return (
    <div className='d-page-wrap'>
      <PageHeader
        kicker='Pryv MCP reference'
        kickerIconSrc='/icon.svg'
        kickerIconAlt=''
        title='MCP resources, tools, PII controls, and troubleshooting.'
        description='Detailed reference material for the OAuth-protected Pryv MCP surface. Setup instructions stay on the main MCP guide.'
      >
        <a href='/docs/mcp' className='p-link-secondary'>
          Back to MCP guide
        </a>
        <a href={mcpUrl} target='_blank' rel='noopener noreferrer' className='p-link-primary'>
          Open MCP endpoint
        </a>
      </PageHeader>

      <div className='d-note'>
        Canonical MCP server URL: <span className='d-mono'>{mcpUrl}</span>
        <span className='mx-2 text-border'>|</span>
        Pryv API keys are for <span className='d-mono'>/v1/*</span>, not MCP.
      </div>

      <section className='d-even-section'>
        <div className='d-panel-lg'>
          <p className='d-kicker'>Resources</p>
          <InfoRows items={resourceRows} />
        </div>
        <div className='d-panel-lg'>
          <p className='d-kicker'>Tools</p>
          <InfoRows items={toolRows} />
        </div>
      </section>

      <section className='cv-auto grid gap-6 lg:grid-cols-[0.95fr_1.05fr]'>
        <div className='grid gap-6'>
          <CodeBlock code={piiSnippet} label='PII preview request shape' />
          <div className='d-panel-lg'>
            <p className='d-kicker'>PII request controls</p>
            <InfoRows items={piiControlRows} />
          </div>
        </div>
        <div className='d-panel-lg'>
          <p className='d-kicker'>PII redaction coverage</p>
          <h2 className='d-h2'>
            Pryv detects {defaultPiiEntities.length + additionalPiiEntities.length} types of
            personal data, {defaultPiiEntities.length} of them by default.
          </h2>
          <p className='mt-3 text-sm text-muted-foreground'>
            <span className='d-mono'>pryv://capabilities</span> returns the same lists. Redaction
            misses some values: the{' '}
            <a href='/docs/reference/api/privacy' className='underline'>
              API privacy reference
            </a>{' '}
            has measured rates.
          </p>
          <PiiEntityLists />
        </div>
      </section>

      <section className='cv-auto grid gap-6 lg:grid-cols-[0.95fr_1.05fr]'>
        <CodeBlock code={probeSnippet} label='Unauthenticated probe' />
        <div className='d-panel-lg'>
          <p className='d-kicker'>Troubleshooting</p>
          <BulletList
            items={troubleshootingItems}
            className='d-muted-stack'
            markerClassName='d-brand-marker'
          />
        </div>
      </section>
    </div>
  )
}
