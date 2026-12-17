'use client'

import {useEffect, useMemo, useRef, useState} from 'react'
import type {ModelProvider, ReasoningEffort} from '@/lib/ai/model-catalog'

export type CatalogModelItem = {
  id: string
  name: string
  description: string
  provider: ModelProvider
  supportsVision: boolean
  supportsPdf: boolean
  supportsWebSearch: boolean
  reasoningEfforts: readonly ReasoningEffort[]
  defaultReasoningEffort: ReasoningEffort
}

const providerLabels: Record<ModelProvider, string> = {
  openai: 'OpenAI',
  anthropic: 'Anthropic',
  google: 'Google',
  xai: 'xAI',
}

const providerFilters: Array<{value: 'all' | ModelProvider; label: string}> = [
  {value: 'all', label: 'All providers'},
  {value: 'openai', label: 'OpenAI'},
  {value: 'anthropic', label: 'Anthropic'},
  {value: 'google', label: 'Google'},
  {value: 'xai', label: 'xAI'},
]

function getCapabilitySummary(model: CatalogModelItem) {
  return [
    `Vision ${model.supportsVision ? 'yes' : 'no'}`,
    `PDF ${model.supportsPdf ? 'yes' : 'no'}`,
    `Web search ${model.supportsWebSearch ? 'yes' : 'no'}`,
    `Reasoning: ${model.reasoningEfforts.join('/')}`,
  ].join(' · ')
}

export function ModelsCatalogClient({models}: {models: CatalogModelItem[]}) {
  const [providerFilter, setProviderFilter] = useState<'all' | ModelProvider>('all')
  const [query, setQuery] = useState('')
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current)
    }
  }, [])

  const filteredModels = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase()
    return models.filter((model) => {
      if (providerFilter !== 'all' && model.provider !== providerFilter) return false
      if (!normalizedQuery) return true
      return (
        model.name.toLowerCase().includes(normalizedQuery) ||
        model.id.toLowerCase().includes(normalizedQuery) ||
        model.description.toLowerCase().includes(normalizedQuery) ||
        providerLabels[model.provider].toLowerCase().includes(normalizedQuery)
      )
    })
  }, [models, providerFilter, query])

  async function handleCopyId(id: string) {
    try {
      await navigator.clipboard.writeText(id)
      setCopiedId(id)
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current)
      copyTimerRef.current = setTimeout(() => setCopiedId(null), 1500)
    } catch {}
  }

  return (
    <div className='space-y-4'>
      <div className='flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between'>
        <div className='flex flex-wrap gap-2' role='group' aria-label='Filter models by provider'>
          {providerFilters.map((filter) => {
            const active = providerFilter === filter.value
            return (
              <button
                key={filter.value}
                type='button'
                onClick={() => setProviderFilter(filter.value)}
                className={`rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-brand-blue-500 bg-brand-blue-500 text-black'
                    : 'border-border bg-background text-muted-foreground hover:text-foreground'
                }`}
              >
                {filter.label}
              </button>
            )
          })}
        </div>
        <div className='w-full sm:w-64'>
          <input
            type='search'
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder='Search models or IDs...'
            aria-label='Search models'
            className='w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm text-foreground placeholder:text-muted-foreground'
          />
        </div>
      </div>

      <div className='overflow-x-auto rounded-md border border-border'>
        <div className='d-model-head'>
          <span>Provider</span>
          <span>Model</span>
          <span>ID</span>
          <span>Capabilities &amp; Actions</span>
        </div>
        {filteredModels.length === 0 ? (
          <div className='border-t border-border px-4 py-6 text-sm text-muted-foreground'>
            No models match your filter.
          </div>
        ) : (
          filteredModels.map((model) => (
            <div key={model.id} className='d-model-row items-center'>
              <span>{providerLabels[model.provider]}</span>
              <span className='font-semibold text-foreground'>{model.name}</span>
              <span className='font-mono text-xs text-foreground'>{model.id}</span>
              <div className='flex min-w-0 flex-wrap items-center justify-between gap-2'>
                <span className='min-w-0 text-xs text-muted-foreground'>
                  {getCapabilitySummary(model)}
                </span>
                <div className='flex shrink-0 items-center gap-2'>
                  <button
                    type='button'
                    onClick={() => void handleCopyId(model.id)}
                    className='rounded-md border border-border bg-background px-2 py-1 text-[11px] font-semibold text-foreground hover:bg-muted'
                  >
                    {copiedId === model.id ? 'Copied' : 'Copy ID'}
                  </button>
                  <a
                    href={`/playground?model=${encodeURIComponent(model.id)}`}
                    className='rounded-md border border-border bg-background px-2 py-1 text-[11px] font-semibold text-foreground hover:bg-muted'
                  >
                    Try
                  </a>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
