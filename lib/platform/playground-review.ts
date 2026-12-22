import {chatModels} from '@/lib/ai/models'

export type PlaygroundDraft = {
  surface: 'bearer' | 'mpp'
  apiBaseUrl: string
  apiKey: string
  stream: boolean
  body: {
    model: string
    messages: {role: string; content: unknown}[]
    reasoning?: {effort: string}
    piiEntities?: string[]
  }
}

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

// Only the originating, immutable React draft can consume this receipt. The TEE
// independently authenticates the receipt and checks the effective request.
export function reviewPreview(draft: PlaygroundDraft, result: unknown) {
  const preview = object(result) ? result.preview : null
  if (!object(preview)) return null
  // This composer only sends a single user turn with optional inline images.
  if (preview.context != null && preview.context !== '') return null
  for (const value of [preview.urls, preview.normalizedTools, preview.attachmentIds]) {
    if (value != null && (!Array.isArray(value) || value.length)) return null
  }
  const provider = chatModels.find((item) => item.id === draft.body.model)?.provider
  const effort = draft.body.reasoning?.effort
  const reasoning = preview.reasoning
  if (
    !provider ||
    preview.provider !== provider ||
    preview.modelId !== draft.body.model ||
    (effort && effort !== 'none'
      ? !object(reasoning) || reasoning.effort !== effort
      : reasoning != null)
  )
    return null
  const receipt = preview.previewReceipt
  if (typeof receipt !== 'string') return null
  const expiresAt = Number(/^v1\.preview\.([1-9]\d{12})\.[0-9a-f]{64}$/.exec(receipt)?.[1])
  if (!(expiresAt > Date.now())) return null
  const sent = draft.body.messages[0]?.content
  const content = preview.contentForModel
  const images: string[] = []
  let text: unknown = content
  if (Array.isArray(sent)) {
    if (
      !Array.isArray(content) ||
      content.length !== sent.length ||
      content[0]?.type !== 'input_text'
    )
      return null
    text = content[0].text
    for (const part of content.slice(1)) {
      if (
        part?.type !== 'input_image' ||
        typeof part.image_url !== 'string' ||
        !/^data:image\/(?:png|jpeg|webp);base64,[a-zA-Z0-9+/]+=*$/.test(part.image_url)
      )
        return null
      images.push(part.image_url)
    }
  }
  if (typeof text !== 'string' || !text.trim()) return null
  let consumed = false
  return {
    expiresAt,
    images,
    text,
    provider,
    consume(current: PlaygroundDraft) {
      if (consumed || draft !== current || Date.now() >= expiresAt) return null
      consumed = true
      return receipt
    },
  }
}
