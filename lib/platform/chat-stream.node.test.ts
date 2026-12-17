import assert from 'node:assert/strict'
import test from 'node:test'
import {readChatStream} from './chat-stream'

test('MPP chunk boundaries preserve UTF-8, multiline data, usage and receipts', async () => {
  const raw = [
    ': heartbeat',
    '',
    'event: message',
    'data: {"choices":[',
    'data: {"delta":{"content":"€"}}]}',
    '',
    'event: pryv.usage',
    'data: {"total":1}',
    '',
    'event: payment-receipt',
    'data: signed-receipt',
    '',
    'data: [DONE]',
    '',
    '',
  ].join('\r\n')
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const byte of new TextEncoder().encode(raw)) controller.enqueue(Uint8Array.of(byte))
      controller.close()
    },
  })
  let result = {output: '', raw: ''}
  await readChatStream(stream, (output, raw) => {
    result = {output, raw}
  })
  assert.deepEqual(result, {output: '€', raw})
})

test('an interrupted paid stream preserves the partial output and never fabricates a receipt', async () => {
  const raw =
    'data: {"choices":[{"delta":{"content":"part"}}]}\n\nevent: error\ndata: settlement unavailable\n\n'
  const stream = new Blob([raw]).stream()
  let result = {output: '', raw: ''}
  await assert.rejects(
    readChatStream(stream, (output, raw) => {
      result = {output, raw}
    }),
    /upstream reported a stream error/,
  )
  assert.deepEqual(result, {output: 'part', raw})
})

test('an unexpected EOF leaves a paid request unresolved', async () => {
  const stream = new Blob([': keepalive\n\n']).stream()
  await assert.rejects(
    readChatStream(stream, () => {}),
    /ended before \[DONE\]/,
  )
})

test('captures TTFT and OpenAI stream usage metadata', async () => {
  const raw = [
    'data: {"choices":[{"delta":{"content":"Hello"}}]}',
    '',
    'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}',
    '',
    'data: {"choices":[],"usage":{"prompt_tokens":12,"completion_tokens":4,"total_tokens":16}}',
    '',
    'data: [DONE]',
    '',
    '',
  ].join('\n')
  let latestOutput = ''
  let latestMeta:
    | {
        ttftMs: number | null
        usage: {
          prompt_tokens?: number | null
          completion_tokens?: number | null
          total_tokens?: number | null
        } | null
      }
    | undefined
  await readChatStream(new Blob([raw]).stream(), (output, _raw, meta) => {
    latestOutput = output
    latestMeta = meta
  })
  assert.equal(latestOutput, 'Hello')
  assert.ok(typeof latestMeta?.ttftMs === 'number' && latestMeta.ttftMs >= 0)
  assert.deepEqual(latestMeta?.usage, {
    prompt_tokens: 12,
    completion_tokens: 4,
    total_tokens: 16,
  })
})

test('a TEE gateway error in a message followed by [DONE] retains output and fails the request', async () => {
  const raw = [
    'event: message',
    'data: {"choices":[{"delta":{"content":"partial"}}]}',
    '',
    'event: message',
    'data: {"error":{"message":"Internal error","type":"server_error","code":"internal_error"}}',
    '',
    'event: message',
    'data: [DONE]',
    '',
    '',
  ].join('\n')
  let result = {output: '', raw: ''}
  await assert.rejects(
    readChatStream(new Blob([raw]).stream(), (output, raw) => {
      result = {output, raw}
    }),
    /upstream reported a stream error/,
  )
  assert.deepEqual(result, {output: 'partial', raw})
})
