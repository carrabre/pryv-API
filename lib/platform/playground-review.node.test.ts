import assert from 'node:assert/strict'
import {test} from 'node:test'
import {type PlaygroundDraft, reviewPreview} from './playground-review'

const draft: PlaygroundDraft = {
  surface: 'bearer',
  apiBaseUrl: 'https://example.test',
  apiKey: 'synthetic-key',
  stream: true,
  body: {
    model: 'gpt-6.2-sol',
    messages: [{role: 'user', content: 'user@example.test'}],
    reasoning: {effort: 'medium'},
  },
}
function response() {
  return {
    provider: 'openai',
    modelId: draft.body.model,
    reasoning: {effort: 'medium'},
    contentForModel: '<EMAIL_1>',
    previewReceipt: `v1.preview.${Date.now() + 60000}.${'a'.repeat(64)}`,
  }
}
test('only the originating draft can consume the exact receipt once, and display output excludes secrets', () => {
  const preview = response()
  const review = reviewPreview(draft, {preview, piiParameters: {'<EMAIL_1>': 'user@example.test'}})
  assert.ok(review)
  assert.doesNotMatch(JSON.stringify(review), /synthetic-key|v1\.preview|user@example/)
  for (const change of [
    {apiKey: 'other'},
    {surface: 'mpp' as const},
    {apiBaseUrl: 'https://other.test'},
    {stream: false},
    {body: {...draft.body, model: 'gpt-6-luna'}},
    {body: {...draft.body, reasoning: {effort: 'low'}}},
    {body: {...draft.body, messages: []}},
    {},
  ]) {
    assert.equal(review.consume({...draft, ...change}), null)
  }
  assert.equal(review.consume(draft), preview.previewReceipt)
  assert.equal(review.consume(draft), null)
})
test('blocked mismatches, missing evidence and expiration on either side of consent', (t) => {
  const preview = response()
  for (const change of [
    {modelId: 'gpt-6-luna'},
    {provider: 'google'},
    {context: 'unexpected context'},
    {urls: ['https://other.test']},
    {normalizedTools: ['web_search']},
    {attachmentIds: ['extra']},

    {reasoning: null},
    {reasoning: {effort: 'low'}},
    {contentForModel: ''},
    {previewReceipt: undefined},
    {previewReceipt: 'v1.preview.invalid'},
    {previewReceipt: preview.previewReceipt.toUpperCase()},
  ]) {
    assert.equal(reviewPreview(draft, {preview: {...preview, ...change}}), null)
  }
  const review = reviewPreview(draft, {preview})
  assert.ok(review)
  const expired = Date.now() + 90000
  t.mock.method(Date, 'now', () => expired)
  assert.equal(review.consume(draft), null)
  assert.equal(reviewPreview(draft, {preview}), null)
})
test('multimodal review requires matching, inline redacted image parts', () => {
  const input = {
    ...draft,
    body: {
      ...draft.body,
      messages: [{role: 'user', content: [{type: 'text'}, {type: 'image_url'}]}],
    },
  }
  const preview = response()
  const text = {type: 'input_text', text: '<EMAIL_1>'}
  const part = {type: 'input_image', image_url: 'data:image/png;base64,YQ=='}
  for (const contentForModel of [
    'text',
    [text],
    [text, {...part, image_url: 'https://other.test/image.png'}],
    [text, {...part, image_url: 'data:image/svg+xml;base64,YQ=='}],
  ]) {
    assert.equal(reviewPreview(input, {preview: {...preview, contentForModel}}), null)
  }
  assert.deepEqual(
    reviewPreview(input, {preview: {...preview, contentForModel: [text, part]}})?.images,
    [part.image_url],
  )
})
