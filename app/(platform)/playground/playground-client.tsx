'use client'

import {useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react'
import {PageHeader} from '@/components/platform/page-header'
import {toast} from '@/components/toast-store'
import {
  chatModels,
  DEFAULT_CHAT_MODEL,
  getSupportedReasoningEfforts,
  isModelId,
  resolveModelId,
  type ModelProvider,
  type ReasoningEffort,
} from '@/lib/ai/models'
import {readChatStream, type ChatStreamUsage} from '@/lib/platform/chat-stream'
import {reviewPreview} from '@/lib/platform/playground-review'
import {getApiBaseUrl} from '@/lib/platform/api-client'
import type {defaultPiiEntities} from '@/lib/platform/pii-entities'
import {PREVIEW_FEE} from '@/lib/platform/pricing'

type PlaygroundResponse = {
  output: string
  raw: string
  status: number
  elapsedMs: number | null
  ttftMs: number | null
  usage: ChatStreamUsage | null
}

type ApiSurface = 'bearer' | 'mpp'
type EndpointMode = 'chat' | 'preview'
type ReasoningSelection = 'default' | ReasoningEffort

type UploadedAsset = {
  id: string
  name: string
  contentType: string
  dataUrl: string
}

const providerOrder: readonly ModelProvider[] = ['openai', 'anthropic', 'google', 'xai']
const providerLabels: Record<ModelProvider, string> = {
  openai: 'OpenAI',
  anthropic: 'Anthropic',
  google: 'Google',
  xai: 'xAI',
}

const groupedModelOptions = providerOrder
  .map((provider) => ({
    provider,
    label: providerLabels[provider],
    models: chatModels
      .filter((item) => item.provider === provider)
      .map((item) => ({id: item.id, name: item.name})),
  }))
  .filter((group) => group.models.length > 0)

const reasoningLabels: Record<ReasoningEffort, string> = {
  none: 'None',
  minimal: 'Minimal',
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  xhigh: 'X-High',
  max: 'Max',
}

type PiiEntity = (typeof defaultPiiEntities)[number]

const piiEntityLabels: Record<PiiEntity, string> = {
  EMAIL_ADDRESS: 'Email',
  PHONE_NUMBER: 'Phone',
  PERSON: 'Person',
  ADDRESS: 'Address',
  LOCATION: 'Location',
  SECRET: 'Passwords & keys',
  USERNAME: 'Username',
  US_SSN: 'SSN',
  US_ITIN: 'ITIN',
  US_PASSPORT: 'Passport',
  US_DRIVER_LICENSE: 'Driver License',
  UK_NHS: 'UK NHS',
  UK_NINO: 'UK NINO',
  NATIONAL_ID: 'National ID',
  MEDICAL_LICENSE: 'Medical License',
  VEHICLE_PLATE: 'License Plate',
  CREDIT_CARD: 'Credit Card',
  CREDIT_CARD_LAST4: 'Card Last 4',
  US_BANK_NUMBER: 'US Bank',
  US_EIN: 'EIN',
  IBAN_CODE: 'IBAN',
  RECEIPT_NUMBER: 'Receipt Number',
  CRYPTO: 'Crypto',
  IP_ADDRESS: 'IP Address',
  MAC_ADDRESS: 'MAC Address',
  NRP: 'Nationality, Religion, Politics',
  DATE_TIME: 'Date/Time',
  DATE: 'Date',
  URL: 'URL',
}
const piiEntityOptions = Object.keys(piiEntityLabels) as PiiEntity[]

function formatJson(value: unknown) {
  try {
    return JSON.stringify(value, null, 2)
  } catch {
    return String(value)
  }
}

function shellSingleQuote(value: string) {
  return `'${value.replace(/'/g, `'\\''`)}'`
}

function toDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Failed to read file.'))
    reader.onload = () => resolve(String(reader.result))
    reader.readAsDataURL(file)
  })
}

function isAbortError(err: unknown) {
  return (
    (err instanceof DOMException && err.name === 'AbortError') ||
    (err instanceof Error && err.name === 'AbortError')
  )
}

export default function PlaygroundClient() {
  const apiBaseUrl = getApiBaseUrl()
  const canUseBearerApi = Boolean(apiBaseUrl)
  const [surface, setSurface] = useState<ApiSurface>('bearer')
  const [apiKey, setApiKey] = useState('')
  const [model, setModel] = useState<string>(DEFAULT_CHAT_MODEL)
  const [reasoning, setReasoning] = useState<ReasoningSelection>('default')
  const [prompt, setPrompt] = useState('Hello from the Pryv API Playground.')
  const [stream, setStream] = useState(true)
  const [review, setReview] = useState<ReturnType<typeof reviewPreview>>(null)
  const [loadedImages, setLoadedImages] = useState(new Set<number>())
  const [reading, setReading] = useState(false)
  const [piiEntities, setPiiEntities] = useState<PiiEntity[]>([])
  const [assets, setAssets] = useState<UploadedAsset[]>([])
  const [loading, setLoading] = useState(false)
  const [response, setResponse] = useState<PlaygroundResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [copiedTarget, setCopiedTarget] = useState<'json' | 'curl' | 'output' | null>(null)
  const abortControllerRef = useRef<AbortController | null>(null)
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (typeof window === 'undefined') return
    const param = new URLSearchParams(window.location.search).get('model')
    if (!param) return
    const resolved = isModelId(param) ? param : resolveModelId(param)
    setModel(resolved)
  }, [])

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort()
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current)
    }
  }, [])

  const supportedEfforts = useMemo(() => getSupportedReasoningEfforts(model), [model])

  const effectiveReasoning: ReasoningSelection = useMemo(() => {
    if (reasoning === 'default') return 'default'
    return (supportedEfforts as readonly string[]).includes(reasoning) ? reasoning : 'default'
  }, [reasoning, supportedEfforts])

  const messageContent = useMemo(() => {
    if (!assets.length) return prompt
    const parts: Array<
      {type: 'text'; text: string} | {type: 'image_url'; image_url: {url: string; detail?: string}}
    > = [{type: 'text', text: prompt}]

    assets.forEach((asset) => {
      parts.push({type: 'image_url', image_url: {url: asset.dataUrl, detail: 'auto'}})
    })

    return parts
  }, [assets, prompt])

  const requestBody = useMemo(
    () => ({
      model,
      messages: [{role: 'user', content: messageContent}],
      ...(effectiveReasoning !== 'default' ? {reasoning: {effort: effectiveReasoning}} : {}),
      ...(piiEntities.length ? {piiEntities} : {}),
    }),
    [effectiveReasoning, messageContent, model, piiEntities],
  )

  const draft = useMemo(
    () => ({body: requestBody, apiKey, apiBaseUrl, surface, stream}),
    [requestBody, apiKey, apiBaseUrl, surface, stream],
  )
  useLayoutEffect(() => {
    abortControllerRef.current?.abort()
    abortControllerRef.current = null
    setLoading(false)
    setResponse(null)
    setReview(null)
    setError(null)
  }, [draft, reading])
  useEffect(() => {
    if (!review) return
    const timer = setTimeout(
      () => {
        setReview(null)
        setError('Preview expired. Review a fresh preview before sending.')
      },
      Math.max(0, review.expiresAt - Date.now()),
    )
    return () => clearTimeout(timer)
  }, [review])
  const requestPreview = useMemo(() => formatJson(requestBody), [requestBody])
  const requestPath = surface === 'mpp' ? '/mpp/v1/pii/preview' : '/v1/pii/preview'

  const curlSnippet = useMemo(() => {
    const base = apiBaseUrl || 'https://api.pryv.ai'
    const fullUrl = `${base}${requestPath}`
    const headers = [
      '-H "Content-Type: application/json"',
      surface === 'bearer' ? '-H "Authorization: Bearer $PRYV_API_KEY"' : null,
    ].filter(Boolean)
    return `curl -X POST ${shellSingleQuote(fullUrl)} \\\n  ${headers.join(' \\\n  ')} \\\n  -d ${shellSingleQuote(JSON.stringify(requestBody))}`
  }, [apiBaseUrl, requestBody, requestPath, surface])

  const handleCopyText = useCallback(async (value: string, target: 'json' | 'curl' | 'output') => {
    try {
      await navigator.clipboard.writeText(value)
      setCopiedTarget(target)
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current)
      copyTimerRef.current = setTimeout(() => setCopiedTarget(null), 1500)
    } catch {
      toast({type: 'error', description: 'Clipboard access failed.'})
    }
  }, [])

  const togglePiiEntity = useCallback((entity: PiiEntity) => {
    setPiiEntities((current) =>
      current.includes(entity) ? current.filter((item) => item !== entity) : [...current, entity],
    )
  }, [])

  const handleUpload = useCallback(async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? [])
    if (!files.length) return

    if (files.some((file) => !file.type.startsWith('image/'))) {
      event.target.value = ''
      toast({
        type: 'error',
        description: 'Only image uploads are supported. Video redaction is unavailable.',
      })
      return
    }

    const input = event.currentTarget
    setReading(true)
    try {
      const uploaded = await Promise.all(
        files.map(async (file) => {
          const dataUrl = await toDataUrl(file)
          return {
            id: `${file.name}-${file.size}-${file.lastModified}`,
            name: file.name,
            contentType: file.type,
            dataUrl,
          } satisfies UploadedAsset
        }),
      )
      setAssets((prev) => [...prev, ...uploaded])
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to upload file.'
      toast({type: 'error', description: message})
    } finally {
      input.value = ''
      setReading(false)
    }
  }, [])

  const handleRemoveAsset = useCallback((id: string) => {
    setAssets((prev) => prev.filter((asset) => asset.id !== id))
  }, [])

  const handleStop = useCallback(() => {
    abortControllerRef.current?.abort()
    abortControllerRef.current = null
    setLoading(false)
  }, [])

  const handleSubmit = useCallback(
    async (endpoint: EndpointMode) => {
      if (abortControllerRef.current || reading) return
      if (surface === 'bearer' && !canUseBearerApi) {
        toast({type: 'error', description: 'Missing NEXT_PUBLIC_API_BASE_URL.'})
        return
      }
      if (surface === 'bearer' && !apiKey.trim()) {
        toast({type: 'error', description: 'Add an API key to send a request.'})
        return
      }
      if (!model.trim()) {
        toast({type: 'error', description: 'Model is required.'})
        return
      }
      if (!prompt.trim()) {
        toast({type: 'error', description: 'Prompt is required.'})
        return
      }

      if (endpoint === 'chat' && review && loadedImages.size !== review.images.length) return
      const previewReceipt = endpoint === 'chat' ? review?.consume(draft) : null
      if (endpoint === 'chat' && !previewReceipt) {
        setReview(null)
        setError('Preview unavailable or expired. Review a fresh preview before sending.')
        return
      }
      const base = surface === 'mpp' ? '/api/playground/mpp' : apiBaseUrl
      const requestUrl =
        base + (endpoint === 'preview' ? '/v1/pii/preview' : '/v1/chat/completions')
      const body =
        endpoint === 'preview'
          ? requestBody
          : {
              ...requestBody,
              previewReceipt,
              stream: surface === 'mpp' || stream,
              ...(surface === 'bearer' && stream ? {stream_options: {include_usage: true}} : {}),
            }
      setReview(null)
      const controller = new AbortController()
      abortControllerRef.current = controller
      const startedAt = performance.now()

      setLoading(true)
      setError(null)
      setResponse(null)

      try {
        const res = await fetch(requestUrl, {
          redirect: 'error',
          cache: 'no-store',
          credentials: surface === 'bearer' ? 'omit' : 'same-origin',
          referrerPolicy: 'no-referrer',
          signal: controller.signal,
          method: 'POST',
          headers: {
            ...(surface === 'bearer' ? {Authorization: `Bearer ${apiKey.trim()}`} : {}),
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(body),
        })

        if (!res.ok) {
          const failure = await res.json().catch(() => null)
          if (controller.signal.aborted) return
          // Only the code. It is a fixed identifier, while messages can repeat parts of the request.
          const code = String(failure?.error?.code ?? failure?.code ?? '')
          const message =
            res.status === 409
              ? 'Request rejected. Review a fresh preview before sending.'
              : `Request failed: ${res.status}${/^\w{1,64}$/.test(code) ? ` ${code}` : ''}`
          setError(message)
          const challenge = res.status === 402 ? res.headers.get('WWW-Authenticate') : null
          const raw = challenge ? `WWW-Authenticate: ${challenge}\n\n${message}` : message
          setResponse({
            output: '',
            raw,
            status: res.status,
            elapsedMs: Math.round(performance.now() - startedAt),
            ttftMs: null,
            usage: null,
          })
          return
        }

        if (endpoint === 'chat' && (surface === 'mpp' || stream)) {
          if (!res.body) {
            throw new Error('Streaming response was empty.')
          }

          await readChatStream(res.body, (output, raw, meta) => {
            if (controller.signal.aborted) return
            setResponse({
              output,
              raw,
              status: res.status,
              elapsedMs: Math.round(performance.now() - startedAt),
              ttftMs: meta?.ttftMs ?? null,
              usage: meta?.usage ?? null,
            })
          })
          return
        }

        const json = await res.json()
        if (controller.signal.aborted) return
        const elapsedMs = Math.round(performance.now() - startedAt)
        if (endpoint === 'preview') {
          const nextReview = reviewPreview(draft, json)
          if (!nextReview) {
            setError(
              'The preview is missing, expired or does not match this request. Chat is blocked.',
            )
            return
          }
          setLoadedImages(new Set())
          setReview(nextReview)
          setResponse({
            output: nextReview.text,
            raw: formatJson({
              provider: nextReview.provider,
              modelId: model,
              reasoning: json.preview.reasoning,
              images: nextReview.images.length,
            }),
            status: res.status,
            elapsedMs,
            ttftMs: null,
            usage: null,
          })
          return
        }
        const output = json?.choices?.[0]?.message?.content ?? ''
        const usage =
          json?.usage && typeof json.usage === 'object'
            ? {
                prompt_tokens: json.usage.prompt_tokens ?? null,
                completion_tokens: json.usage.completion_tokens ?? null,
                total_tokens: json.usage.total_tokens ?? null,
              }
            : null
        setResponse({
          output,
          raw: formatJson(json),
          status: res.status,
          elapsedMs,
          ttftMs: null,
          usage,
        })
      } catch (err) {
        if (controller.signal.aborted || isAbortError(err)) {
          return
        }
        const message = 'Request failed.'
        setError(message)
        setResponse(
          (partial) =>
            partial ?? {
              output: '',
              raw: message,
              status: 0,
              elapsedMs: Math.round(performance.now() - startedAt),
              ttftMs: null,
              usage: null,
            },
        )
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null
          setLoading(false)
        }
      }
    },
    [
      apiKey,
      apiBaseUrl,
      canUseBearerApi,
      loadedImages,
      draft,
      model,
      prompt,
      reading,
      requestBody,
      review,
      stream,
      surface,
    ],
  )

  return (
    <div className='mx-auto max-w-5xl space-y-10'>
      <PageHeader
        kicker='API Playground'
        title='Test Pryv bearer and MPP request shapes.'
        description='Build `/v1/*` or `/mpp/*` requests, choose `piiEntities`, and inspect the raw response or payment challenge.'
      />

      {surface === 'bearer' && !canUseBearerApi ? (
        <div className='rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800'>
          NEXT_PUBLIC_API_BASE_URL is not configured.
        </div>
      ) : null}

      <section className='grid gap-6 lg:grid-cols-[1.05fr_0.95fr]'>
        <div className='rounded-md border border-border bg-background p-6 text-foreground lg:p-8'>
          <h2 className='text-2xl font-semibold text-foreground'>Request builder</h2>
          <p className='mt-2 text-sm text-muted-foreground'>
            Bearer requests go directly to the API. MPP requests pass through the dashboard and
            payment gateway. Both use browser-managed transport. Enclave-verified inference is
            unavailable in this playground. Preview sends the original content to the service. Chat
            may send undetected identifiers to the selected model provider.
          </p>
          <div className='mt-6 grid gap-4'>
            <div>
              <label
                htmlFor='playground-surface'
                className='text-xs font-semibold uppercase tracking-[0.24em] text-muted-foreground'
              >
                Surface
              </label>
              <select
                id='playground-surface'
                value={surface}
                onChange={(event) => {
                  const next = event.target.value as ApiSurface
                  setSurface(next)
                }}
                className='mt-2 w-full rounded-md border border-input bg-background px-4 py-3 text-sm text-foreground'
              >
                <option value='bearer'>Bearer API (/v1/*)</option>
                <option value='mpp'>MPP direct-pay (/mpp/*)</option>
              </select>
            </div>
            {surface === 'bearer' ? (
              <div>
                <label
                  htmlFor='playground-api-key'
                  className='text-xs font-semibold uppercase tracking-[0.24em] text-muted-foreground'
                >
                  API key
                </label>
                <input
                  id='playground-api-key'
                  type='password'
                  autoComplete='off'
                  placeholder='pryv_...'
                  value={apiKey}
                  onChange={(event) => setApiKey(event.target.value)}
                  className='mt-2 w-full rounded-md border border-input bg-background px-4 py-3 text-sm text-foreground'
                />
              </div>
            ) : (
              <div className='rounded-md border border-border bg-background px-4 py-3 text-sm text-muted-foreground'>
                MPP requests go through the server-side playground proxy so the browser can inspect
                the raw payment challenge. Use an MPP client to retry the request with a credential.
              </div>
            )}
            <div className='grid gap-3 sm:grid-cols-2'>
              <div>
                <label
                  htmlFor='playground-model'
                  className='text-xs font-semibold uppercase tracking-[0.24em] text-muted-foreground'
                >
                  Model
                </label>
                <select
                  id='playground-model'
                  value={model}
                  onChange={(event) => setModel(event.target.value)}
                  className='mt-2 w-full rounded-md border border-input bg-background px-4 py-3 text-sm text-foreground'
                >
                  {groupedModelOptions.map((group) => (
                    <optgroup key={group.provider} label={group.label}>
                      {group.models.map((option) => (
                        <option key={option.id} value={option.id}>
                          {option.name} ({option.id})
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor='playground-reasoning'
                  className='text-xs font-semibold uppercase tracking-[0.24em] text-muted-foreground'
                >
                  Reasoning effort
                </label>
                <select
                  id='playground-reasoning'
                  value={effectiveReasoning}
                  onChange={(event) => setReasoning(event.target.value as ReasoningSelection)}
                  className='mt-2 w-full rounded-md border border-input bg-background px-4 py-3 text-sm text-foreground disabled:opacity-60'
                >
                  <option value='default'>Default (model setting)</option>
                  {supportedEfforts.map((effort) => (
                    <option key={effort} value={effort}>
                      {reasoningLabels[effort]}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className='flex items-center'>
              <label className='flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.24em] text-muted-foreground'>
                <input
                  type='checkbox'
                  checked={surface === 'mpp' ? true : stream}
                  onChange={(event) => setStream(event.target.checked)}
                  disabled={surface === 'mpp'}
                  className='h-4 w-4 rounded border border-input disabled:opacity-60'
                />
                Stream response {surface === 'mpp' ? '(required)' : ''}
              </label>
            </div>
            <div>
              <div className='flex items-center justify-between gap-3'>
                <label
                  htmlFor='playground-prompt'
                  className='text-xs font-semibold uppercase tracking-[0.24em] text-muted-foreground'
                >
                  Prompt
                </label>
                <span className='text-[11px] text-muted-foreground'>
                  Cmd/Ctrl + Enter to preview
                </span>
              </div>
              <textarea
                id='playground-prompt'
                rows={6}
                spellCheck={false}
                value={prompt}
                onChange={(event) => setPrompt(event.target.value)}
                onKeyDown={(event) => {
                  if ((event.metaKey || event.ctrlKey) && event.key === 'Enter' && !loading) {
                    event.preventDefault()
                    void handleSubmit('preview')
                  }
                }}
                className='mt-2 w-full rounded-md border border-input bg-background px-4 py-3 text-sm text-foreground'
              />
            </div>
            <div>
              <div className='flex items-center justify-between gap-3'>
                <span className='text-xs font-semibold uppercase tracking-[0.24em] text-muted-foreground'>
                  PII entities
                </span>
                <button
                  type='button'
                  onClick={() => setPiiEntities([])}
                  className='text-[11px] font-semibold uppercase tracking-[0.2em] text-muted-foreground hover:text-foreground'
                >
                  Use backend defaults
                </button>
              </div>
              <div className='mt-2 flex flex-wrap gap-2'>
                {piiEntityOptions.map((entity) => {
                  const active = piiEntities.includes(entity)
                  return (
                    <button
                      key={entity}
                      type='button'
                      aria-pressed={active}
                      onClick={() => togglePiiEntity(entity)}
                      className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? 'border-brand-blue-500 bg-brand-blue-500 text-black'
                          : 'border-border bg-background text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {piiEntityLabels[entity]}
                    </button>
                  )
                })}
              </div>
              <p role='status' className='mt-2 text-xs text-muted-foreground'>
                {piiEntities.length
                  ? 'Custom selection replaces the full default list. Only selected types will be checked.'
                  : 'Using backend defaults: all of these types. Selecting any type will replace the default list.'}{' '}
                Detection can miss personal data. Use synthetic examples.
              </p>
            </div>
            <div>
              <label
                htmlFor='playground-uploads'
                className='text-xs font-semibold uppercase tracking-[0.24em] text-muted-foreground'
              >
                Image uploads
              </label>
              <input
                id='playground-uploads'
                type='file'
                accept='image/*'
                multiple
                onChange={handleUpload}
                disabled={reading}
                className='mt-2 block w-full text-sm text-muted-foreground file:mr-4 file:rounded-md file:border-0 file:bg-muted file:px-4 file:py-2 file:text-xs file:font-semibold file:text-foreground hover:file:bg-muted/80'
              />
              {assets.length ? (
                <div className='mt-3 grid gap-2'>
                  {assets.map((asset) => (
                    <div
                      key={asset.id}
                      className='flex items-center justify-between rounded-md border border-border bg-background px-3 py-2 text-xs text-muted-foreground'
                    >
                      <span className='truncate'>
                        {asset.name} ({asset.contentType})
                      </span>
                      <button
                        type='button'
                        onClick={() => handleRemoveAsset(asset.id)}
                        className='rounded-md border border-border bg-background px-2 py-1 text-[11px] font-semibold text-foreground'
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className='mt-2 text-xs text-muted-foreground'>No attachments yet.</p>
              )}
              <p className='mt-2 text-xs text-muted-foreground'>
                Up to 5 images of 1.5 MiB and 40 megapixels each: PNG, JPEG, WebP, GIF, BMP or TIFF.
              </p>
            </div>
            <p className='text-sm text-muted-foreground'>
              Preview is billed separately from chat: {PREVIEW_FEE} for each successful one, and
              every chat needs one. Review the redacted content below before sending. MPP challenges
              do not trigger automatic payment.
            </p>
            <div className='flex flex-wrap items-center gap-3'>
              <button
                type='button'
                onClick={() => void handleSubmit('preview')}
                disabled={loading || reading}
                className='flex-1 rounded-md bg-brand-blue-500 px-6 py-3 text-sm font-semibold text-black disabled:cursor-not-allowed disabled:opacity-60'
              >
                {loading
                  ? 'Sending...'
                  : surface === 'mpp'
                    ? 'Inspect preview payment challenge'
                    : `Request billed preview (${PREVIEW_FEE})`}
              </button>
              {loading ? (
                <button
                  type='button'
                  onClick={handleStop}
                  className='rounded-md border border-border bg-background px-4 py-3 text-sm font-semibold text-foreground'
                >
                  Stop
                </button>
              ) : null}
            </div>
          </div>
        </div>

        <div className='space-y-6'>
          <div className='rounded-md border border-border bg-background p-6 text-foreground lg:p-8'>
            <div className='flex flex-wrap items-center justify-between gap-2'>
              <p className='text-xs font-semibold uppercase tracking-widest text-muted-foreground'>
                Request preview
              </p>
              <div className='flex items-center gap-2'>
                <button
                  type='button'
                  onClick={() => void handleCopyText(requestPreview, 'json')}
                  className='rounded-md border border-border bg-background px-2.5 py-1 text-[11px] font-semibold text-foreground'
                >
                  {copiedTarget === 'json' ? 'Copied JSON' : 'Copy JSON'}
                </button>
                <button
                  type='button'
                  onClick={() => void handleCopyText(curlSnippet, 'curl')}
                  className='rounded-md border border-border bg-background px-2.5 py-1 text-[11px] font-semibold text-foreground'
                >
                  {copiedTarget === 'curl' ? 'Copied cURL' : 'Copy cURL'}
                </button>
              </div>
            </div>
            <p className='mt-2 text-sm text-muted-foreground'>
              Target route: <span className='font-mono text-foreground'>{requestPath}</span>
            </p>
            <pre className='mt-4 max-h-80 overflow-auto rounded-md bg-muted px-4 py-3 text-xs leading-relaxed text-foreground font-mono'>
              <code>{requestPreview}</code>
            </pre>
          </div>
          <div className='rounded-md border border-border bg-background p-6 text-foreground lg:p-8'>
            <div className='flex flex-wrap items-center justify-between gap-2'>
              <p className='text-xs font-semibold uppercase tracking-widest text-muted-foreground'>
                Response
              </p>
              {response?.output ? (
                <button
                  type='button'
                  onClick={() => void handleCopyText(response.output, 'output')}
                  className='rounded-md border border-border bg-background px-2.5 py-1 text-[11px] font-semibold text-foreground'
                >
                  {copiedTarget === 'output' ? 'Copied output' : 'Copy output'}
                </button>
              ) : null}
            </div>
            {response ? (
              <div className='mt-3 flex flex-wrap gap-2 text-[11px] font-mono text-muted-foreground'>
                {response.status > 0 ? (
                  <span className='rounded-md border border-border bg-muted px-2 py-0.5 text-foreground'>
                    status {response.status}
                  </span>
                ) : null}
                {response.ttftMs !== null ? (
                  <span className='rounded-md border border-border bg-muted px-2 py-0.5'>
                    TTFT {response.ttftMs}ms
                  </span>
                ) : null}
                {response.elapsedMs !== null ? (
                  <span className='rounded-md border border-border bg-muted px-2 py-0.5'>
                    total {response.elapsedMs}ms
                  </span>
                ) : null}
                {response.usage?.total_tokens != null ? (
                  <span className='rounded-md border border-border bg-muted px-2 py-0.5'>
                    tokens {response.usage.prompt_tokens ?? '?'}/
                    {response.usage.completion_tokens ?? '?'}/{response.usage.total_tokens}
                  </span>
                ) : null}
              </div>
            ) : null}
            {error ? <p className='mt-3 text-sm text-red-600'>{error}</p> : null}
            {response ? (
              <div className='mt-4 space-y-4 text-sm text-muted-foreground'>
                <div>
                  <p className='text-xs font-semibold uppercase tracking-widest text-muted-foreground'>
                    Output
                  </p>
                  <pre className='mt-2 whitespace-pre-wrap rounded-md bg-background px-4 py-3 text-xs text-foreground'>
                    {response.output || '—'}
                  </pre>
                  {review ? (
                    <div className='mt-3 grid gap-3'>
                      {review.images.map((src, i) => (
                        <img
                          key={assets[i].id}
                          onLoad={() => setLoadedImages((prev) => new Set(prev).add(i))}
                          onError={() => {
                            setReview(null)
                            setResponse(null)
                            setError('Image preview failed. Chat is blocked.')
                          }}
                          src={src}
                          alt={`Redacted attachment ${i + 1}`}
                          className='max-w-full'
                        />
                      ))}
                      <p>
                        Check for missed identifiers. Chat sends this content to{' '}
                        {providerLabels[review.provider]} using {model} with {effectiveReasoning}{' '}
                        reasoning and is billed separately.
                      </p>
                      <button
                        type='button'
                        disabled={loading || reading || loadedImages.size !== review.images.length}
                        onClick={() => void handleSubmit('chat')}
                        className='rounded-md bg-brand-blue-500 px-6 py-3 text-sm font-semibold text-black disabled:opacity-60'
                      >
                        Approve preview and send chat
                      </button>
                    </div>
                  ) : null}
                </div>
                <div>
                  <p className='text-xs font-semibold uppercase tracking-widest text-muted-foreground'>
                    {review ? 'Preview details' : `Raw response (status ${response.status})`}
                  </p>
                  <pre className='mt-2 max-h-64 overflow-auto rounded-md bg-background px-4 py-3 text-xs text-foreground font-mono'>
                    {response.raw || '—'}
                  </pre>
                </div>
              </div>
            ) : (
              <p className='mt-3 text-sm text-muted-foreground'>No response yet.</p>
            )}
          </div>
        </div>
      </section>
    </div>
  )
}
