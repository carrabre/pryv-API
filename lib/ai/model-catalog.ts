/**
 * The model definitions in this file
 * should always be kept in-sync with `models.py` in `pryv-tee`.
 * If any model is added here, add it in `pryv-tee` too.
 */

interface BasicModelInfo {
  id: string
  name: string
  description: string
  provider: 'openai' | 'xai' | 'anthropic' | 'google'
  devOnly: boolean
}

// 'none' is accepted by the API and means no setting, so no model lists it.
export type ReasoningEffort = 'none' | 'minimal' | 'low' | 'medium' | 'high' | 'xhigh' | 'max'

interface ModelInfo extends BasicModelInfo {
  supportsVision: boolean
  supportsPdf: boolean
  supportsWebSearch: boolean
  reasoningEfforts: readonly ReasoningEffort[]
  /** What the provider uses when a request names no effort. */
  defaultReasoningEffort: ReasoningEffort
}

export const Models = {
  'gpt-6.3-astra': {
    id: 'gpt-6.3-astra',
    name: 'GPT 6.3 Astra',
    description: "OpenAI's highest-capability frontier reasoning model",
    provider: 'openai',
    devOnly: false,
    supportsVision: true,
    supportsPdf: true,
    supportsWebSearch: true,
    reasoningEfforts: ['low', 'medium', 'high', 'xhigh', 'max'] as const,
    defaultReasoningEffort: 'medium',
  },
  'gpt-6.2-sol': {
    id: 'gpt-6.2-sol',
    name: 'GPT 6.2 Sol',
    description: "OpenAI's default flagship multimodal model",
    provider: 'openai',
    devOnly: false,
    supportsVision: true,
    supportsPdf: true,
    supportsWebSearch: true,
    reasoningEfforts: ['low', 'medium', 'high', 'xhigh', 'max'] as const,
    defaultReasoningEffort: 'medium',
  },
  'gpt-6.1-terra': {
    id: 'gpt-6.1-terra',
    name: 'GPT 6.1 Terra',
    description: "OpenAI's balanced speed and cost model",
    provider: 'openai',
    devOnly: false,
    supportsVision: true,
    supportsPdf: true,
    supportsWebSearch: true,
    reasoningEfforts: ['low', 'medium', 'high', 'xhigh', 'max'] as const,
    defaultReasoningEffort: 'medium',
  },
  'gpt-6-luna': {
    id: 'gpt-6-luna',
    name: 'GPT 6 Luna',
    description: "OpenAI's ultra-fast lightweight model",
    provider: 'openai',
    devOnly: false,
    supportsVision: true,
    supportsPdf: true,
    supportsWebSearch: true,
    reasoningEfforts: ['low', 'medium', 'high', 'xhigh', 'max'] as const,
    defaultReasoningEffort: 'medium',
  },
  'claude-fable-5-2': {
    id: 'claude-fable-5-2',
    name: 'Claude Fable 5.2',
    description: "Anthropic's frontier intelligence model",
    provider: 'anthropic',
    devOnly: false,
    supportsVision: true,
    supportsPdf: true,
    supportsWebSearch: true,
    reasoningEfforts: ['low', 'medium', 'high', 'xhigh', 'max'] as const,
    defaultReasoningEffort: 'high',
  },
  'claude-opus-5-6': {
    id: 'claude-opus-5-6',
    name: 'Claude Opus 5.6',
    description: "Anthropic's flagship deep reasoning model",
    provider: 'anthropic',
    devOnly: false,
    supportsVision: true,
    supportsPdf: true,
    supportsWebSearch: true,
    reasoningEfforts: ['low', 'medium', 'high', 'xhigh', 'max'] as const,
    defaultReasoningEffort: 'medium',
  },
  'claude-opus-5-5': {
    id: 'claude-opus-5-5',
    name: 'Claude Opus 5.5',
    description: "Anthropic's previous Opus model",
    provider: 'anthropic',
    devOnly: false,
    supportsVision: true,
    supportsPdf: true,
    supportsWebSearch: true,
    reasoningEfforts: ['low', 'medium', 'high', 'xhigh', 'max'] as const,
    defaultReasoningEffort: 'medium',
  },
  'claude-sonnet-5-6': {
    id: 'claude-sonnet-5-6',
    name: 'Claude Sonnet 5.6',
    description: "Anthropic's balance of speed and intelligence",
    provider: 'anthropic',
    devOnly: false,
    supportsVision: true,
    supportsPdf: true,
    supportsWebSearch: true,
    reasoningEfforts: ['low', 'medium', 'high', 'xhigh', 'max'] as const,
    defaultReasoningEffort: 'medium',
  },
  'claude-sonnet-5-5': {
    id: 'claude-sonnet-5-5',
    name: 'Claude Sonnet 5.5',
    description: "Anthropic's previous Sonnet model",
    provider: 'anthropic',
    devOnly: false,
    supportsVision: true,
    supportsPdf: true,
    supportsWebSearch: true,
    reasoningEfforts: ['low', 'medium', 'high', 'xhigh', 'max'] as const,
    defaultReasoningEffort: 'high',
  },
  'claude-haiku-5-5': {
    id: 'claude-haiku-5-5',
    name: 'Claude Haiku 5.5',
    description: "Anthropic's fast instant-response model",
    provider: 'anthropic',
    devOnly: false,
    supportsVision: true,
    supportsPdf: true,
    supportsWebSearch: true,
    reasoningEfforts: ['low', 'medium', 'high', 'xhigh', 'max'] as const,
    defaultReasoningEffort: 'medium',
  },
  'gemini-4-carbon': {
    id: 'gemini-4-carbon',
    name: 'Gemini 4 Carbon',
    description: "Google's flagship multimodal reasoning model",
    provider: 'google',
    devOnly: false,
    supportsVision: true,
    supportsPdf: true,
    supportsWebSearch: true,
    reasoningEfforts: ['low', 'medium', 'high'] as const,
    defaultReasoningEffort: 'medium',
  },
  'gemini-4-neon': {
    id: 'gemini-4-neon',
    name: 'Gemini 4 Neon',
    description: "Google's high-capability versatile model",
    provider: 'google',
    devOnly: false,
    supportsVision: true,
    supportsPdf: true,
    supportsWebSearch: true,
    reasoningEfforts: ['low', 'medium', 'high', 'xhigh'] as const,
    defaultReasoningEffort: 'high',
  },
  'gemini-helium': {
    id: 'gemini-helium',
    name: 'Gemini Helium',
    description: "Google's fast multimodal model",
    provider: 'google',
    devOnly: false,
    supportsVision: true,
    supportsPdf: true,
    supportsWebSearch: true,
    reasoningEfforts: ['minimal', 'low', 'medium', 'high', 'xhigh'] as const,
    defaultReasoningEffort: 'high',
  },
  'gemini-4-hydrogen': {
    id: 'gemini-4-hydrogen',
    name: 'Gemini 4 Hydrogen',
    description: "Google's previous fast model",
    provider: 'google',
    devOnly: false,
    supportsVision: true,
    supportsPdf: true,
    supportsWebSearch: true,
    reasoningEfforts: ['low', 'medium', 'high', 'xhigh'] as const,
    defaultReasoningEffort: 'high',
  },
  'gemini-3.5-flash-lite': {
    id: 'gemini-3.5-flash-lite',
    name: 'Gemini 3.5 Flash-Lite',
    description: "Google's lowest-cost model",
    provider: 'google',
    devOnly: false,
    supportsVision: true,
    supportsPdf: true,
    supportsWebSearch: true,
    reasoningEfforts: ['minimal', 'low', 'medium', 'high'] as const,
    defaultReasoningEffort: 'minimal',
  },
  'grok-4.7': {
    id: 'grok-4.7',
    name: 'Grok 4.7',
    description: "xAI's flagship reasoning model",
    provider: 'xai',
    devOnly: false,
    supportsVision: true,
    supportsPdf: true,
    supportsWebSearch: true,
    reasoningEfforts: ['low', 'medium', 'high', 'xhigh'] as const,
    defaultReasoningEffort: 'high',
  },
  'grok-4.3': {
    id: 'grok-4.3',
    name: 'Grok 4.3',
    description: "xAI's fast reasoning model",
    provider: 'xai',
    devOnly: false,
    supportsVision: true,
    supportsPdf: true,
    supportsWebSearch: true,
    reasoningEfforts: ['low', 'medium', 'high', 'xhigh'] as const,
    defaultReasoningEffort: 'low',
  },
} as const satisfies Record<string, ModelInfo>

export type ModelId = keyof typeof Models
export type Model = (typeof Models)[ModelId]
export type ModelName = Model['name']
export type ModelProvider = Model['provider']
