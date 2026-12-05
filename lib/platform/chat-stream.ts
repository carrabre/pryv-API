// MPP may send usage and payment receipts after the chat's [DONE] event.
export async function readChatStream(
  stream: ReadableStream<Uint8Array>,
  onUpdate: (output: string, raw: string) => void,
) {
  const reader = stream.pipeThrough(new TextDecoderStream()).getReader()
  let pending = ''
  let raw = ''
  let output = ''
  let event = ''
  let data: string[] = []
  let chatDone = false
  let failed = false
  const line = (value: string) => {
    if (!value) {
      if (data.length && event === 'error') failed = true
      if (data.length && (!event || event === 'message') && !chatDone) {
        const payload = data.join('\n')
        if (payload === '[DONE]') chatDone = true
        else {
          const message = JSON.parse(payload)
          if (message?.error) failed = true
          const delta = message?.choices?.[0]?.delta?.content
          if (typeof delta === 'string') output += delta
        }
      }
      event = ''
      data = []
      return
    }
    const separator = value.indexOf(':')
    const field = separator < 0 ? value : value.slice(0, separator)
    const content = separator < 0 ? '' : value.slice(separator + 1).replace(/^ /, '')
    if (field === 'event') event = content
    if (field === 'data') data.push(content)
  }

  try {
    while (true) {
      const {done, value = ''} = await reader.read()
      pending += value
      raw += value
      const lines = pending.split(/\r\n|\r|\n/)
      pending = lines.pop() ?? ''
      // A CR at a chunk boundary may be the first half of CRLF.
      if (!done && value.endsWith('\r')) pending = `${lines.pop() ?? ''}\r`
      for (const item of lines) line(item)
      onUpdate(output, raw)
      if (done) break
    }
    if (failed) throw new Error('The upstream reported a stream error. See the raw response.')
    if (!chatDone)
      throw new Error('Stream ended before [DONE]. Check request status before retrying.')
  } finally {
    await reader.cancel()
    reader.releaseLock()
  }
}
