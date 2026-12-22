import assert from 'node:assert/strict'
import test from 'node:test'

import {
  DEFAULT_CHAT_MODEL,
  chatModels,
  getModel,
  getSupportedReasoningEfforts,
  resolveModelId,
  supportsPdf,
  supportsWebSearch,
} from './models'

test('canonical API model catalog matches the Pryv backend contract', () => {
  assert.deepEqual(
    chatModels.map((model) => model.id).sort(),
    [
      'gpt-6.3-astra',
      'gpt-6.2-sol',
      'gpt-6.1-terra',
      'gpt-6-luna',
      'claude-fable-5-2',
      'claude-opus-5-6',
      'claude-opus-5-5',
      'claude-sonnet-5-6',
      'claude-sonnet-5-5',
      'claude-haiku-5-5',
      'gemini-4-carbon',
      'gemini-4-neon',
      'gemini-helium',
      'gemini-4-hydrogen',
      'gemini-3.5-flash-lite',
      'grok-4.7',
      'grok-4.3',
    ].sort(),
  )

  assert.equal(DEFAULT_CHAT_MODEL, 'gpt-6.2-sol')
  assert.equal(getModel('gpt-6.2-sol').name, 'GPT 6.2 Sol')
  assert.equal(getModel('claude-opus-5-6').name, 'Claude Opus 5.6')
  assert.equal(supportsWebSearch('gpt-6.2-sol'), true)
  assert.equal(supportsWebSearch('claude-sonnet-5-6'), true)
  assert.equal(supportsWebSearch('claude-opus-5-6'), true)
  assert.equal(supportsPdf('grok-4.3'), true)

  for (const model of chatModels) {
    assert.ok(model.reasoningEfforts.length > 0, `${model.id} missing reasoningEfforts`)
    assert.ok(
      (model.reasoningEfforts as readonly string[]).includes(model.defaultReasoningEffort),
      `${model.id} defaultReasoningEffort not in reasoningEfforts`,
    )
    assert.deepEqual(getSupportedReasoningEfforts(model.id), model.reasoningEfforts)
  }
  assert.deepEqual(getSupportedReasoningEfforts('gpt-6.3-astra'), [
    'low',
    'medium',
    'high',
    'xhigh',
    'max',
  ])
  assert.deepEqual(getSupportedReasoningEfforts('gemini-4-carbon'), ['low', 'medium', 'high'])
  // 'none' sends no setting and the model still thinks, so it is not offered as an effort.
  assert.ok(
    !chatModels.some((model) => (model.reasoningEfforts as readonly string[]).includes('none')),
  )
})

test('legacy model ids normalize to the canonical API catalog', () => {
  assert.equal(resolveModelId('gpt-5.6'), 'gpt-6.2-sol')
  assert.equal(resolveModelId('gpt-5.5'), 'gpt-6.2-sol')
  assert.equal(resolveModelId('gpt-5.5-pro'), 'gpt-6.3-astra')
  assert.equal(resolveModelId('gpt-5.1'), 'gpt-6.2-sol')
  assert.equal(resolveModelId('gpt-5.2'), 'gpt-6.2-sol')
  assert.equal(resolveModelId('gpt-5.3'), 'gpt-6.2-sol')
  assert.equal(resolveModelId('gpt-5.4'), 'gpt-6.2-sol')
  assert.equal(resolveModelId('gpt-5.4-pro'), 'gpt-6.2-sol')
  assert.equal(resolveModelId('gpt-5.6-luna'), 'gpt-6-luna')
  assert.equal(resolveModelId('gemini-2.5-pro'), 'gemini-helium')
  assert.equal(resolveModelId('gemini-3.1-pro-preview'), 'gemini-helium')
  assert.equal(resolveModelId('gemini-3-flash-preview'), 'gemini-3.5-flash-lite')
  assert.equal(resolveModelId('claude-opus-5'), 'claude-opus-5-5')
  assert.equal(resolveModelId('claude-sonnet-5'), 'claude-sonnet-5-5')
  assert.equal(resolveModelId('claude-fable-5'), 'claude-fable-5-2')
  assert.equal(resolveModelId('claude-sonnet-4-6'), 'claude-sonnet-5-5')
  assert.equal(resolveModelId('claude-sonnet-4-5'), 'claude-sonnet-5-6')
  assert.equal(resolveModelId('claude-opus-4-7'), 'claude-opus-5-5')
  assert.equal(resolveModelId('claude-opus-4-6'), 'claude-opus-5-5')
  assert.equal(resolveModelId('grok-4.6'), 'grok-4.7')
  assert.equal(resolveModelId('grok-4-1-fast-reasoning'), 'grok-4.3')
  assert.equal(resolveModelId('grok-4'), 'grok-4.3')
})
